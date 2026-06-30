"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendMail = void 0;
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
const firestore_2 = require("firebase-functions/v2/firestore");
const params_1 = require("firebase-functions/params");
const resend_1 = require("resend");
(0, app_1.initializeApp)();
const resendApiKey = (0, params_1.defineSecret)('RESEND_API_KEY');
// ─── Trigger: nueva doc en coleccion "mail" ────────────────────────────────────
exports.sendMail = (0, firestore_2.onDocumentCreated)({
    document: 'mail/{docId}',
    secrets: [resendApiKey],
    region: 'us-central1',
}, async (event) => {
    var _a;
    const snap = event.data;
    if (!snap)
        return;
    const data = snap.data();
    const db = (0, firestore_1.getFirestore)();
    const ref = db.collection('mail').doc(event.params['docId']);
    console.log('[sendMail] doc recibido:', JSON.stringify({ to: data.to, subject: data.subject, status: data.status }));
    if (data.status === 'sent' || data.status === 'error') {
        console.log('[sendMail] ya procesado, saliendo');
        return;
    }
    const resend = new resend_1.Resend(resendApiKey.value());
    const toArray = Array.isArray(data.to) ? data.to : [data.to];
    const fromAddress = (_a = data.from) !== null && _a !== void 0 ? _a : 'LemaCare <onboarding@resend.dev>';
    console.log('[sendMail] enviando a:', toArray, 'from:', fromAddress);
    try {
        const result = await resend.emails.send(Object.assign(Object.assign({ from: fromAddress, to: toArray, subject: data.subject, html: data.html }, (data.text ? { text: data.text } : {})), (data.replyTo ? { replyTo: data.replyTo } : {})));
        console.log('[sendMail] respuesta Resend:', JSON.stringify(result));
        await ref.update({
            status: 'sent',
            sentAt: firestore_1.Timestamp.now(),
        });
        console.log('[sendMail] estado actualizado a sent');
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error('[sendMail] error:', message);
        await ref.update({
            status: 'error',
            error: message,
        });
    }
});
//# sourceMappingURL=index.js.map