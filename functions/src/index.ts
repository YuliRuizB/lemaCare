import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { defineSecret } from 'firebase-functions/params';
import { Resend } from 'resend';

initializeApp();

const resendApiKey = defineSecret('RESEND_API_KEY');

// ─── Interfaces ────────────────────────────────────────────────────────────────

interface AlertDocument {
  customerId: string;
  type: string;
  residentName: string;
  branchId: string;
  branchName: string;
  priority: string;
  description: string;
  reportedByName: string;
}

interface MailDocument {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  from?: string;
  replyTo?: string;
  status?: 'pending' | 'sent' | 'error';
  error?: string;
  sentAt?: Timestamp;
}

// ─── Trigger: nueva doc en coleccion "mail" ────────────────────────────────────

export const sendMail = onDocumentCreated(
  {
    document: 'mail/{docId}',
    secrets: [resendApiKey],
    region: 'us-central1',
  },
  async (event) => {
    const snap = event.data;
    if (!snap) return;

    const data = snap.data() as MailDocument;
    const db = getFirestore();
    const ref = db.collection('mail').doc(event.params['docId']);

    console.log('[sendMail] doc recibido:', JSON.stringify({ to: data.to, subject: data.subject, status: data.status }));

    if (data.status === 'sent' || data.status === 'error') {
      console.log('[sendMail] ya procesado, saliendo');
      return;
    }

    const resend = new Resend(resendApiKey.value());
    const toArray = Array.isArray(data.to) ? data.to : [data.to];
    const fromAddress = data.from ?? 'LemaCare <onboarding@resend.dev>';

    console.log('[sendMail] enviando a:', toArray, 'from:', fromAddress);

    try {
      const result = await resend.emails.send({
        from: fromAddress,
        to: toArray,
        subject: data.subject,
        html: data.html,
        ...(data.text ? { text: data.text } : {}),
        ...(data.replyTo ? { replyTo: data.replyTo } : {}),
      });

      console.log('[sendMail] respuesta Resend:', JSON.stringify(result));

      await ref.update({
        status: 'sent',
        sentAt: Timestamp.now(),
      });
      console.log('[sendMail] estado actualizado a sent');
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[sendMail] error:', message);
      await ref.update({
        status: 'error',
        error: message,
      });
    }
  },
);

// ─── Trigger: nueva alerta → push al staff de la sede ─────────────────────────

export const notifyStaffOnAlert = onDocumentCreated(
  { document: 'alerts/{alertId}', region: 'us-central1' },
  async (event) => {
    const snap = event.data;
    if (!snap) return;

    const alert = snap.data() as AlertDocument;
    const db = getFirestore();

    const typeLabel =
      alert.type === 'emergencia' ? '🚨 Emergencia'
      : alert.type === 'alerta_salud' ? '⚕️ Alerta de salud'
      : alert.type === 'notificacion' ? '📢 Notificación'
      : '⚠️ Incidencia';

    // Leer tokens FCM de todos los usuarios de la sede
    const tokensSnap = await db
      .collection('fcmTokens')
      .where('customerId', '==', alert.customerId)
      .where('branchId', 'in', [alert.branchId, 'all'])
      .get();

    const tokens: string[] = tokensSnap.docs
      .map((d) => d.data()['token'] as string)
      .filter(Boolean);

    if (!tokens.length) {
      console.log('[notifyStaffOnAlert] sin tokens registrados para', alert.branchId);
      return;
    }

    console.log('[notifyStaffOnAlert] enviando a', tokens.length, 'tokens');

    const messaging = getMessaging();
    const result = await messaging.sendEachForMulticast({
      tokens,
      notification: {
        title: `${typeLabel} — ${alert.residentName}`,
        body: alert.description.length > 120
          ? alert.description.slice(0, 117) + '...'
          : alert.description,
      },
      data: {
        type: alert.type,
        branchId: alert.branchId,
        branchName: alert.branchName,
        reportedBy: alert.reportedByName,
        alertId: event.params['alertId'],
      },
      android: { priority: 'high' },
      apns: { payload: { aps: { sound: 'default', badge: 1 } } },
    });

    console.log('[notifyStaffOnAlert] éxito:', result.successCount, '| fallo:', result.failureCount);

    // Limpiar tokens inválidos
    const invalidTokenDocs = tokensSnap.docs.filter((_, i) => {
      const r = result.responses[i];
      return !r.success && (
        r.error?.code === 'messaging/invalid-registration-token' ||
        r.error?.code === 'messaging/registration-token-not-registered'
      );
    });
    await Promise.all(invalidTokenDocs.map((d) => d.ref.delete()));
  },
);
