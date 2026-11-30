import { NextRequest, NextResponse } from 'next/server';
import { getMongoDb } from '@/lib/mongodb';
import { escapeRegex, stripPublicProductSecrets } from '@/lib/security';
import { rewriteR2Value } from '@/lib/data-api-policy';

export async function GET(req: NextRequest) {
  try {
    const q = req.nextUrl.searchParams.get('q')?.trim() || '';
    if (!q || q.length < 1) {
      return NextResponse.json({ products: [] });
    }

    const limitParam = parseInt(req.nextUrl.searchParams.get('limit') || '8', 10);
    const limit = Math.min(Math.max(1, limitParam), 20);

    const escaped = escapeRegex(q);
    const regex = { $regex: escaped, $options: 'i' };

    const db = await getMongoDb();
    const filter = {
      $or: [
        { name: regex },
        { brand: regex },
        { categories: regex },
        { sku: regex },
        { permalink: regex },
      ],
    };

    const docs = await db
      .collection('products')
      .find(filter)
      .project({
        _id: 1,
        id: 1,
        name: 1,
        permalink: 1,
        price: 1,
        originalPrice: 1,
        discountPercentage: 1,
        brand: 1,
        categories: 1,
        sku: 1,
        stock: 1,
        manageStock: 1,
        images: 1,
        rating: 1,
        reviewCount: 1,
      })
      .limit(limit)
      .toArray();

    const products = docs.map((doc) => {
      const id = doc.permalink || (doc._id ? doc._id.toString() : '');
      const item = {
        ...doc,
        id: doc.id || id,
        _id: doc._id ? doc._id.toString() : id,
      };
      return stripPublicProductSecrets(rewriteR2Value(item));
    });

    return NextResponse.json({ products });
  } catch (error) {
    console.error('Error during live product search:', error);
    return NextResponse.json({ error: 'Search failed', products: [] }, { status: 500 });
  }
}
