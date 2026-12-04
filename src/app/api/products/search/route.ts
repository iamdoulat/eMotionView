import { NextRequest, NextResponse } from 'next/server';
import { getMongoDb } from '@/lib/mongodb';
import { escapeRegex, stripPublicProductSecrets } from '@/lib/security';
import { rewriteR2Value } from '@/lib/data-api-policy';

export async function GET(req: NextRequest) {
  try {
    const suggest = req.nextUrl.searchParams.get('suggest') === '1';
    if (suggest) {
      const db = await getMongoDb();
      const docs = await db
        .collection('products')
        .find({})
        .project({ name: 1, brand: 1, categories: 1, tags: 1 })
        .limit(40)
        .toArray();

      const tagSet = new Set<string>();
      const addCandidate = (raw: unknown) => {
        if (typeof raw !== 'string') return;
        const clean = raw.replace(/\s+/g, ' ').trim();
        if (clean.length >= 3 && clean.length <= 30) {
          tagSet.add(clean);
        }
      };

      for (const doc of docs) {
        if (Array.isArray(doc.tags)) {
          doc.tags.forEach(addCandidate);
        }
        if (Array.isArray(doc.categories)) {
          doc.categories.forEach(addCandidate);
        }
        addCandidate(doc.brand);
        if (typeof doc.name === 'string') {
          const shortName = doc.name.replace(/\s+/g, ' ').trim();
          if (shortName.length <= 30) {
            tagSet.add(shortName);
          } else {
            // Take concise leading words (up to 3 words) when product title is long
            const words = shortName.split(' ').slice(0, 3).join(' ');
            if (words.length >= 4 && words.length <= 28) {
              tagSet.add(words);
            }
          }
        }
      }

      return NextResponse.json(
        { suggestions: Array.from(tagSet).slice(0, 30) },
        { headers: { 'Cache-Control': 'public, max-age=300' } }
      );
    }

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
