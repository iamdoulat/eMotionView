import { NextRequest, NextResponse } from 'next/server';
import { getMongoDb } from '@/lib/mongodb';
import { getDesignatedAdminEmail, sendContactNotificationEmail } from '@/lib/mail';
import { requireAdmin } from '@/lib/server-auth';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit';
import { verifyHmacToken } from '@/lib/crypto';
import { ObjectId } from 'mongodb';

export const dynamic = 'force-dynamic';

/**
 * POST /api/contact
 * Handles contact form submissions with server-signed math captcha validation and admin notification email.
 */
export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, 'contact-submit', 5, 60_000);
  if (limited) return limited;

  try {
    const body = await req.json();
    const { name, email, phone, subject, message, captchaAnswer, challengeToken } = body;

    // 1. Validate required fields
    if (!name || typeof name !== 'string' || !name.trim() || name.trim().length > 120) {
      return NextResponse.json({ success: false, error: 'Name is required (max 120 characters).' }, { status: 400 });
    }
    if (!email || typeof email !== 'string' || !email.includes('@') || email.trim().length > 160) {
      return NextResponse.json({ success: false, error: 'A valid email address is required.' }, { status: 400 });
    }
    if (!subject || typeof subject !== 'string' || !subject.trim() || subject.trim().length > 200) {
      return NextResponse.json({ success: false, error: 'Inquiry subject is required (max 200 characters).' }, { status: 400 });
    }
    if (!message || typeof message !== 'string' || message.trim().length < 5 || message.trim().length > 4000) {
      return NextResponse.json({ success: false, error: 'Message must be between 5 and 4000 characters.' }, { status: 400 });
    }

    // 2. Validate Signed Server Math Captcha Challenge
    if (captchaAnswer === undefined || !challengeToken || typeof challengeToken !== 'string') {
      return NextResponse.json({ success: false, error: 'Please solve the security math challenge.' }, { status: 400 });
    }

    const decodedChallenge = verifyHmacToken<{ answer: number; exp: number; nonce: string }>(challengeToken);
    if (!decodedChallenge || typeof decodedChallenge.exp !== 'number' || decodedChallenge.exp < Date.now()) {
      return NextResponse.json(
        {
          success: false,
          error: 'Security verification expired. Please refresh the captcha and try again.',
        },
        { status: 400 }
      );
    }

    const parsedAnswer = Number(String(captchaAnswer).trim());
    if (isNaN(parsedAnswer) || parsedAnswer !== decodedChallenge.answer) {
      return NextResponse.json(
        {
          success: false,
          error: 'Security verification failed. Please check your math answer and try again.',
        },
        { status: 400 }
      );
    }

    // 3. Resolve designated admin email from General Settings
    const { email: designatedEmail } = await getDesignatedAdminEmail();

    // 4. Save to Database
    const db = await getMongoDb();
    const messageDoc = {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: typeof phone === 'string' ? phone.trim().slice(0, 40) : '',
      subject: subject.trim(),
      message: message.trim(),
      status: 'unread', // 'unread' | 'read' | 'replied'
      createdAt: new Date().toISOString(),
      adminRecipient: designatedEmail,
      ip: getClientIp(req),
      userAgent: (req.headers.get('user-agent') || 'unknown').slice(0, 300),
    };

    let insertedId = '';
    if (db) {
      const result = await db.collection('contact_messages').insertOne(messageDoc);
      insertedId = result.insertedId.toString();
    }

    // 5. Send Email Notification to designated admin email
    const mailResult = await sendContactNotificationEmail(
      {
        name: messageDoc.name,
        email: messageDoc.email,
        phone: messageDoc.phone,
        subject: messageDoc.subject,
        message: messageDoc.message,
        submittedAt: messageDoc.createdAt,
      },
      designatedEmail
    );

    // Update message doc with mail dispatch result
    if (db && insertedId) {
      await db.collection('contact_messages').updateOne(
        { _id: new ObjectId(insertedId) },
        {
          $set: {
            mailDispatched: mailResult.success,
            mailSimulated: mailResult.simulated,
            mailRecipient: mailResult.targetEmail,
          },
        }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Thank you, ${messageDoc.name}! Your message has been received. Our team will review your inquiry and get back to you shortly.`,
    });
  } catch (error: any) {
    console.error('Error processing contact form:', error);
    return NextResponse.json(
      { success: false, error: 'An unexpected error occurred. Please try again later.' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/contact
 * Admin endpoint to list contact messages.
 */
export async function GET(req: NextRequest) {
  const adminUser = await requireAdmin(req);
  if (!adminUser) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const db = await getMongoDb();
    if (!db) {
      return NextResponse.json({ success: true, messages: [] });
    }

    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status');
    const filter: Record<string, any> = {};
    if (status && status !== 'all') {
      filter.status = status;
    }

    const messages = await db
      .collection('contact_messages')
      .find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();

    const formatted = messages.map((m) => ({
      id: m._id.toString(),
      name: m.name,
      email: m.email,
      phone: m.phone,
      subject: m.subject,
      message: m.message,
      status: m.status || 'unread',
      createdAt: m.createdAt,
      adminRecipient: m.adminRecipient,
      mailDispatched: m.mailDispatched,
      mailSimulated: m.mailSimulated,
    }));

    return NextResponse.json({ success: true, messages: formatted });
  } catch (error: any) {
    console.error('Error fetching contact messages:', error);
    return NextResponse.json({ success: false, error: 'Failed to fetch messages' }, { status: 500 });
  }
}

/**
 * PATCH /api/contact
 * Admin endpoint to update message status.
 */
export async function PATCH(req: NextRequest) {
  const adminUser = await requireAdmin(req);
  if (!adminUser) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id, status } = await req.json();
    if (!id || !status || !ObjectId.isValid(String(id))) {
      return NextResponse.json({ success: false, error: 'Valid ID and status are required' }, { status: 400 });
    }

    const db = await getMongoDb();
    if (db) {
      await db.collection('contact_messages').updateOne(
        { _id: new ObjectId(id) },
        { $set: { status, updatedAt: new Date().toISOString() } }
      );
    }

    return NextResponse.json({ success: true, message: 'Message updated' });
  } catch (error: any) {
    console.error('Error updating contact message:', error);
    return NextResponse.json({ success: false, error: 'Failed to update message' }, { status: 500 });
  }
}

/**
 * DELETE /api/contact
 * Admin endpoint to delete a contact message.
 */
export async function DELETE(req: NextRequest) {
  const adminUser = await requireAdmin(req);
  if (!adminUser) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id || !ObjectId.isValid(id)) {
      return NextResponse.json({ success: false, error: 'Valid ID required' }, { status: 400 });
    }

    const db = await getMongoDb();
    if (db) {
      await db.collection('contact_messages').deleteOne({ _id: new ObjectId(id) });
    }

    return NextResponse.json({ success: true, message: 'Message deleted' });
  } catch (error: any) {
    console.error('Error deleting contact message:', error);
    return NextResponse.json({ success: false, error: 'Failed to delete message' }, { status: 500 });
  }
}
