import { NextRequest, NextResponse } from 'next/server';
import { findOne, getMongoDb } from '@/lib/mongodb';
import { type Coupon } from '@/lib/placeholder-data';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { code, subtotal, apply = false } = body;

    if (!code || typeof code !== 'string') {
      return NextResponse.json(
        { valid: false, message: 'Please enter a valid coupon code.' },
        { status: 400 }
      );
    }

    const cleanCode = code.trim().toUpperCase();
    const orderSubtotal = typeof subtotal === 'number' && !isNaN(subtotal) ? subtotal : 0;

    // Search coupon by case-insensitive code
    const db = await getMongoDb();
    const couponDoc = await db.collection('coupons').findOne({
      code: { $regex: new RegExp(`^${cleanCode}$`, 'i') }
    });

    if (!couponDoc) {
      return NextResponse.json({
        valid: false,
        message: `Promo code "${cleanCode}" was not found.`
      });
    }

    const coupon: Coupon = {
      id: couponDoc._id.toString(),
      code: couponDoc.code || cleanCode,
      title: couponDoc.title || '',
      description: couponDoc.description || '',
      discountType: couponDoc.discountType || 'percentage',
      discountAmount: Number(couponDoc.discountAmount) || 0,
      minSpend: couponDoc.minSpend !== undefined ? Number(couponDoc.minSpend) : undefined,
      maxDiscount: couponDoc.maxDiscount !== undefined ? Number(couponDoc.maxDiscount) : undefined,
      startDate: couponDoc.startDate || undefined,
      endDate: couponDoc.endDate || undefined,
      usageLimit: couponDoc.usageLimit !== undefined ? Number(couponDoc.usageLimit) : undefined,
      usedCount: Number(couponDoc.usedCount) || 0,
      isActive: couponDoc.isActive !== false,
      createdAt: couponDoc.createdAt || new Date().toISOString(),
      updatedAt: couponDoc.updatedAt,
    };

    // 1. Active status check
    if (!coupon.isActive) {
      return NextResponse.json({
        valid: false,
        message: `Promo code "${cleanCode}" is currently inactive or disabled.`
      });
    }

    const now = new Date();

    // 2. Start date check
    if (coupon.startDate) {
      const startDate = new Date(coupon.startDate);
      if (now < startDate) {
        return NextResponse.json({
          valid: false,
          message: `Promo code "${cleanCode}" will be active starting ${startDate.toLocaleDateString()}.`
        });
      }
    }

    // 3. Expiry date check
    if (coupon.endDate) {
      const endDate = new Date(coupon.endDate);
      // Set to end of the day if just a date
      if (now > endDate) {
        return NextResponse.json({
          valid: false,
          message: `Promo code "${cleanCode}" expired on ${endDate.toLocaleDateString()}.`
        });
      }
    }

    // 4. Usage limit check
    if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
      return NextResponse.json({
        valid: false,
        message: `Promo code "${cleanCode}" has reached its maximum redemption limit.`
      });
    }

    // 5. Minimum order spend requirement
    if (coupon.minSpend && orderSubtotal < coupon.minSpend) {
      return NextResponse.json({
        valid: false,
        message: `Minimum subtotal of ৳${coupon.minSpend.toLocaleString()} is required to apply "${cleanCode}". (Current: ৳${orderSubtotal.toLocaleString()})`
      });
    }

    // 6. Calculate discount
    let calculatedDiscount = 0;
    if (coupon.discountType === 'percentage') {
      calculatedDiscount = (orderSubtotal * coupon.discountAmount) / 100;
      if (coupon.maxDiscount && coupon.maxDiscount > 0 && calculatedDiscount > coupon.maxDiscount) {
        calculatedDiscount = coupon.maxDiscount;
      }
    } else {
      // Fixed amount
      calculatedDiscount = Math.min(coupon.discountAmount, orderSubtotal);
    }

    // Round to 2 decimal places
    calculatedDiscount = Math.round(calculatedDiscount * 100) / 100;

    // 7. If apply=true, increment redemption count in database
    if (apply) {
      await db.collection('coupons').updateOne(
        { _id: couponDoc._id },
        { 
          $inc: { usedCount: 1 },
          $set: { updatedAt: new Date().toISOString() }
        }
      );
    }

    const discountSummary = coupon.discountType === 'percentage'
      ? `${coupon.discountAmount}% OFF${coupon.maxDiscount ? ` (capped at ৳${coupon.maxDiscount})` : ''}`
      : `৳${coupon.discountAmount} OFF`;

    return NextResponse.json({
      valid: true,
      coupon: {
        id: coupon.id,
        code: coupon.code,
        title: coupon.title,
        discountType: coupon.discountType,
        discountAmount: coupon.discountAmount,
        calculatedDiscount,
        minSpend: coupon.minSpend,
        maxDiscount: coupon.maxDiscount,
      },
      discountSummary,
      message: `Coupon "${cleanCode}" applied! You saved ৳${calculatedDiscount.toLocaleString()}.`
    });

  } catch (error) {
    console.error('Error validating coupon:', error);
    return NextResponse.json(
      { valid: false, message: 'An unexpected error occurred while validating the coupon.' },
      { status: 500 }
    );
  }
}
