
'use server';

import { headers } from 'next/headers';
import { db, doc, getDoc, setDoc, increment } from '@/lib/db';
import { checkRateLimit } from '@/lib/rate-limit';

export async function trackDailyVisitor() {
    try {
        const hdrs = await headers();
        const rawIp = hdrs.get('cf-connecting-ip') || hdrs.get('x-real-ip') || hdrs.get('x-forwarded-for') || 'unknown';
        const ip = rawIp.split(',')[0].trim();
        const rl = checkRateLimit(`analytics-visit:${ip}`, 10, 60_000);
        if (!rl.allowed) {
            return { success: false, error: 'Rate limit exceeded.' };
        }

        const today = new Date().toISOString().split('T')[0]; // Format: YYYY-MM-DD
        const docRef = doc(db, 'analytics', `daily_visits_${today}`);

        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
            await setDoc(docRef, {
                count: increment(1),
                date: today,
            }, { merge: true });
        } else {
            await setDoc(docRef, {
                count: 1,
                date: today,
            });
        }
        return { success: true };
    } catch (error) {
        console.error("Error tracking visitor: ", error);
        return { success: false, error: "Could not track visitor." };
    }
}
