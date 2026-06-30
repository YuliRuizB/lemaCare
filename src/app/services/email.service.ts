import { Injectable } from '@angular/core';
import { addDoc, collection } from 'firebase/firestore';
import { db } from '../firebase';

interface MailPayload {
  to: string | string[];
  subject: string;
  html: string;
  from?: string;
  replyTo?: string;
}

@Injectable({ providedIn: 'root' })
export class EmailService {

  private async send(payload: MailPayload): Promise<void> {
    await addDoc(collection(db, 'mail'), {
      ...payload,
      status: 'pending',
    });
  }

  async sendPaymentNotification(params: {
    toEmail: string;
    residentName: string;
    amount: string;
    concept: string;
    dueDate: string;
    branchName: string;
  }): Promise<void> {
    await this.send({
      to: params.toEmail,
      subject: `Notificacion de pago — ${params.residentName}`,
      html: `
        <div style="font-family:sans-serif;max-width:560px;margin:auto">
          <h2 style="color:#135d79">Notificacion de pago</h2>
          <p>Estimado familiar,</p>
          <p>Te informamos que hay un pago registrado para <strong>${params.residentName}</strong>.</p>
          <table style="width:100%;border-collapse:collapse;margin:16px 0">
            <tr>
              <td style="padding:8px;border-bottom:1px solid #eee;color:#6a8590;font-size:13px">Concepto</td>
              <td style="padding:8px;border-bottom:1px solid #eee;font-weight:700">${params.concept}</td>
            </tr>
            <tr>
              <td style="padding:8px;border-bottom:1px solid #eee;color:#6a8590;font-size:13px">Monto</td>
              <td style="padding:8px;border-bottom:1px solid #eee;font-weight:700;color:#8a6a1a">${params.amount}</td>
            </tr>
            <tr>
              <td style="padding:8px;border-bottom:1px solid #eee;color:#6a8590;font-size:13px">Fecha de corte</td>
              <td style="padding:8px;border-bottom:1px solid #eee;font-weight:700">${params.dueDate}</td>
            </tr>
            <tr>
              <td style="padding:8px;color:#6a8590;font-size:13px">Sede</td>
              <td style="padding:8px;font-weight:700">${params.branchName}</td>
            </tr>
          </table>
          <p style="color:#6a8590;font-size:12px">LemaCare — Sistema de gestion de residencia</p>
          <p style="color:#aaa;font-size:11px">Este es un correo automatico. Por favor no responda este mensaje.</p>
        </div>
      `,
    });
  }

  async sendAlert(params: {
    toEmail: string;
    residentName: string;
    alertType: string;
    message: string;
    branchName: string;
  }): Promise<void> {
    await this.send({
      to: params.toEmail,
      subject: `Alerta: ${params.alertType} — ${params.residentName}`,
      html: `
        <div style="font-family:sans-serif;max-width:560px;margin:auto">
          <h2 style="color:#9e1c1c">&#9888; Alerta: ${params.alertType}</h2>
          <p>Estimado familiar,</p>
          <p>Se ha generado una alerta para <strong>${params.residentName}</strong> en <strong>${params.branchName}</strong>.</p>
          <div style="background:#fff5f5;border-left:4px solid #d94f4f;padding:12px 16px;border-radius:4px;margin:16px 0">
            <p style="margin:0;color:#3a1a1a">${params.message}</p>
          </div>
          <p style="color:#6a8590;font-size:12px">LemaCare — Sistema de gestion de residencia</p>
          <p style="color:#aaa;font-size:11px">Este es un correo automatico. Por favor no responda este mensaje.</p>
        </div>
      `,
    });
  }

  async sendPaymentConfirmation(params: {
    toEmail: string;
    residentName: string;
    monthLabel: string;
    concept: string;
    amount: string;
    branchName: string;
  }): Promise<void> {
    await this.send({
      to: params.toEmail,
      subject: `Pago aplicado — ${params.residentName} · ${params.monthLabel}`,
      html: `
        <div style="font-family:sans-serif;max-width:560px;margin:auto">
          <h2 style="color:#135d79">Pago aplicado correctamente</h2>
          <p>Estimado familiar,</p>
          <p>Le informamos que se ha aplicado un pago para <strong>${params.residentName}</strong> en <strong>${params.branchName}</strong>.</p>
          <table style="width:100%;border-collapse:collapse;margin:16px 0">
            <tr>
              <td style="padding:10px;border-bottom:1px solid #eee;color:#6a8590;font-size:13px">Mes</td>
              <td style="padding:10px;border-bottom:1px solid #eee;font-weight:700">${params.monthLabel}</td>
            </tr>
            <tr>
              <td style="padding:10px;border-bottom:1px solid #eee;color:#6a8590;font-size:13px">Concepto</td>
              <td style="padding:10px;border-bottom:1px solid #eee;font-weight:700">${params.concept}</td>
            </tr>
            <tr>
              <td style="padding:10px;color:#6a8590;font-size:13px">Total pagado</td>
              <td style="padding:10px;font-weight:700;color:#2d7a3a;font-size:1.1em">${params.amount}</td>
            </tr>
          </table>
          <p style="background:#e6f4ea;border-left:4px solid #2d7a3a;padding:10px 14px;border-radius:4px;color:#1a4a22;font-weight:600">
            Su cuenta se encuentra al corriente. Gracias por su pago.
          </p>
          <p style="color:#6a8590;font-size:12px">LemaCare — Sistema de gestion de residencia</p>
          <p style="color:#aaa;font-size:11px">Este es un correo automatico. Por favor no responda este mensaje.</p>
        </div>
      `,
    });
  }

  async sendCustomMessage(params: {
    toEmail: string;
    contactName: string;
    residentName: string;
    branchName: string;
    subject: string;
    body: string;
  }): Promise<void> {
    await this.send({
      to: params.toEmail,
      subject: params.subject,
      html: `
        <div style="font-family:sans-serif;max-width:560px;margin:auto">
          <h2 style="color:#135d79">${params.subject}</h2>
          <p>Estimado/a <strong>${params.contactName}</strong>,</p>
          <div style="background:#f7f9fa;border-left:4px solid #135d79;padding:12px 16px;border-radius:4px;margin:16px 0;white-space:pre-line;color:#2a3a3f">${params.body}</div>
          <p style="color:#6a8590;font-size:13px">Este mensaje es sobre <strong>${params.residentName}</strong> en <strong>${params.branchName}</strong>.</p>
          <hr style="border:none;border-top:1px solid #eee;margin:20px 0"/>
          <p style="color:#aaa;font-size:11px">Este es un correo automatico enviado por LemaCare. Por favor no responda este mensaje.</p>
        </div>
      `,
    });
  }

  async sendPinNotification(params: {
    toEmail: string;
    contactName: string;
    residentName: string;
    pin: string;
    branchName: string;
  }): Promise<void> {
    await this.send({
      to: params.toEmail,
      subject: `Tu PIN de acceso — LemaCare`,
      html: `
        <div style="font-family:sans-serif;max-width:560px;margin:auto">
          <h2 style="color:#135d79">Acceso a LemaCare</h2>
          <p>Estimado/a <strong>${params.contactName}</strong>,</p>
          <p>Se ha generado tu PIN de acceso para consultar la información de <strong>${params.residentName}</strong> en <strong>${params.branchName}</strong>.</p>
          <div style="text-align:center;margin:24px 0">
            <span style="display:inline-block;background:#f0f7fa;border:2px solid #135d79;border-radius:12px;padding:16px 40px;font-size:32px;font-weight:700;letter-spacing:8px;color:#135d79">${params.pin}</span>
          </div>
          <p style="color:#6a8590;font-size:13px">Usa este PIN para ingresar a la plataforma movil de <strong>${params.branchName}</strong> y consultar la informacion de <strong>${params.residentName}</strong>. No lo compartas con nadie.</p>
          <p style="color:#6a8590;font-size:12px">LemaCare — Sistema de gestion de residencia</p>
          <p style="color:#aaa;font-size:11px">Este es un correo automatico. Por favor no responda este mensaje.</p>
        </div>
      `,
    });
  }

  async sendEventNotification(params: {
    toEmails: string[];
    eventName: string;
    eventDate: string;
    description: string;
    branchName: string;
  }): Promise<void> {
    await this.send({
      to: params.toEmails,
      subject: `Evento: ${params.eventName} — ${params.branchName}`,
      html: `
        <div style="font-family:sans-serif;max-width:560px;margin:auto">
          <h2 style="color:#135d79">&#128197; ${params.eventName}</h2>
          <p>Te informamos sobre un proximo evento en <strong>${params.branchName}</strong>.</p>
          <table style="width:100%;border-collapse:collapse;margin:16px 0">
            <tr>
              <td style="padding:8px;border-bottom:1px solid #eee;color:#6a8590;font-size:13px">Fecha</td>
              <td style="padding:8px;border-bottom:1px solid #eee;font-weight:700">${params.eventDate}</td>
            </tr>
            <tr>
              <td style="padding:8px;color:#6a8590;font-size:13px">Descripcion</td>
              <td style="padding:8px">${params.description}</td>
            </tr>
          </table>
          <p style="color:#6a8590;font-size:12px">LemaCare — Sistema de gestion de residencia</p>
          <p style="color:#aaa;font-size:11px">Este es un correo automatico. Por favor no responda este mensaje.</p>
        </div>
      `,
    });
  }

  async sendFollowUpUpdate(params: {
    toEmail: string;
    contactName: string;
    residentName: string;
    branchName: string;
    status: 'improved' | 'same';
    initialDescription: string;
    comment: string;
    currentVitals?: { bloodPressure: string; heartRate: string; glucose: string; oxygenSaturation: string };
    recordedBy: string;
  }): Promise<void> {
    const isImproved = params.status === 'improved';
    const statusLabel = isImproved ? 'Ha mejorado' : 'Sigue en seguimiento';
    const statusColor = isImproved ? '#2d7a50' : '#8a6930';
    const statusBg = isImproved ? '#e6f4ec' : '#fef9ec';
    const statusBorder = isImproved ? '#2d7a50' : '#c8a43c';

    const vitalRow = (label: string, value: string, unit = '') =>
      value ? `<tr>
        <td style="padding:8px 12px;border-bottom:1px solid #e0ecf0;color:#6a8590;font-size:12px">${label}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #e0ecf0;font-weight:700">${value}${unit}</td>
      </tr>` : '';

    const currentVitalsSection = params.currentVitals
      ? `
        <p style="margin:12px 0 4px;font-size:12px;font-weight:700;color:#135d79;text-transform:uppercase;letter-spacing:0.08em">Medición actual</p>
        <table style="width:100%;border-collapse:collapse;background:#f0f7fa;border-radius:8px;overflow:hidden;margin-bottom:16px">
          ${vitalRow('Presión arterial', params.currentVitals.bloodPressure, ' mmHg')}
          ${vitalRow('Frec. cardiaca', params.currentVitals.heartRate, ' lpm')}
          ${vitalRow('Glucosa', params.currentVitals.glucose, ' mg/dL')}
          ${vitalRow('SpO₂', params.currentVitals.oxygenSaturation, '%')}
        </table>`
      : '';

    const commentSection = params.comment
      ? `<div style="background:#f7f9fa;border-left:4px solid #135d79;padding:12px 16px;border-radius:4px;margin:4px 0 16px;white-space:pre-line;color:#2a3a3f">${params.comment}</div>`
      : '';

    await this.send({
      to: params.toEmail,
      subject: `Seguimiento — ${params.residentName}: ${statusLabel}`,
      html: `
        <div style="font-family:sans-serif;max-width:580px;margin:auto">
          <h2 style="color:#135d79">Actualización de salud</h2>
          <p>Estimado/a <strong>${params.contactName}</strong>,</p>
          <p>Le informamos sobre la evolución de <strong>${params.residentName}</strong> en <strong>${params.branchName}</strong>.</p>

          <p style="margin:16px 0 4px;font-size:12px;font-weight:700;color:#9e1c1c;text-transform:uppercase;letter-spacing:0.08em">Motivo de la alerta</p>
          <div style="background:#fff5f5;border-left:4px solid #d94f4f;padding:10px 14px;border-radius:4px;margin-bottom:16px;color:#3a1a1a;font-size:13px">
            ${params.initialDescription}
          </div>

          <div style="background:${statusBg};border-left:4px solid ${statusBorder};padding:12px 16px;border-radius:4px;margin-bottom:16px">
            <strong style="color:${statusColor};font-size:1.05em">${statusLabel}</strong>
          </div>

          ${currentVitalsSection}
          ${commentSection}

          <p style="color:#6a8590;font-size:13px">Registrado por: <strong>${params.recordedBy}</strong></p>
          <hr style="border:none;border-top:1px solid #eee;margin:20px 0"/>
          <p style="color:#6a8590;font-size:12px">LemaCare — Sistema de gestión de residencia</p>
          <p style="color:#aaa;font-size:11px">Este es un correo automático. Por favor no responda este mensaje.</p>
        </div>
      `,
    });
  }

  async sendVitalAlert(params: {
    toEmail: string;
    contactName: string;
    residentName: string;
    branchName: string;
    alerts: { vital: string; value: string; normalRange: string; direction: string }[];
    comment: string;
    recordedBy: string;
  }): Promise<void> {
    const alertRows = params.alerts
      .map(
        (a) => `
        <tr>
          <td style="padding:10px 12px;border-bottom:1px solid #fde8e8;font-weight:600;color:#3a1a1a">${a.vital}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #fde8e8;font-weight:700;color:#c0392b">${a.value}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #fde8e8;color:#6a8590;font-size:12px">${a.normalRange}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #fde8e8;font-size:12px;color:#7a5a1a">${a.direction}</td>
        </tr>`,
      )
      .join('');

    const commentSection = params.comment
      ? `<div style="background:#fff8f0;border-left:4px solid #e67e22;padding:12px 16px;border-radius:4px;margin:16px 0;white-space:pre-line;color:#3a2a10">${params.comment}</div>`
      : '';

    await this.send({
      to: params.toEmail,
      subject: `⚠️ Signo vital atípico — ${params.residentName}`,
      html: `
        <div style="font-family:sans-serif;max-width:580px;margin:auto">
          <h2 style="color:#9e1c1c">&#9888; Signo vital atípico</h2>
          <p>Estimado/a <strong>${params.contactName}</strong>,</p>
          <p>Durante el registro diario de salud de <strong>${params.residentName}</strong> en <strong>${params.branchName}</strong>, se detectaron los siguientes valores fuera del rango de referencia:</p>
          <table style="width:100%;border-collapse:collapse;background:#fff5f5;border-radius:8px;overflow:hidden;margin:16px 0">
            <thead>
              <tr style="background:#fde8e8">
                <th style="padding:10px 12px;text-align:left;font-size:12px;color:#6a3a3a;font-weight:700">Signo vital</th>
                <th style="padding:10px 12px;text-align:left;font-size:12px;color:#6a3a3a;font-weight:700">Valor registrado</th>
                <th style="padding:10px 12px;text-align:left;font-size:12px;color:#6a3a3a;font-weight:700">Rango normal</th>
                <th style="padding:10px 12px;text-align:left;font-size:12px;color:#6a3a3a;font-weight:700">Observación</th>
              </tr>
            </thead>
            <tbody>${alertRows}</tbody>
          </table>
          ${commentSection}
          <p style="color:#6a8590;font-size:13px">Registrado por: <strong>${params.recordedBy}</strong></p>
          <hr style="border:none;border-top:1px solid #eee;margin:20px 0"/>
          <p style="color:#6a8590;font-size:12px">LemaCare — Sistema de gestion de residencia</p>
          <p style="color:#aaa;font-size:11px">Este es un correo automatico. Por favor no responda este mensaje.</p>
        </div>
      `,
    });
  }
}
