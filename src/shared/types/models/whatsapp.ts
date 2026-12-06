export type WhatsAppMessageKind = 'request' | 'confirmation' | 'reminder' | 'cancellation' | 'reschedule' | 'reply';
export type WhatsAppMessageStatus = 'scheduled' | 'sent' | 'failed';

export interface WhatsAppMessage {
  id: string;
  appointmentId: string;
  clinicId: string;
  patientId: string;
  kind: WhatsAppMessageKind;
  body: string;
  status: WhatsAppMessageStatus;
  scheduledFor: string;
  sentAt?: string;
  fromPhone?: string;
}

export type ClinicWhatsAppLinkState = 'idle' | 'starting' | 'qr' | 'connected' | 'disconnected';

export interface ClinicWhatsAppReply {
  id: string;
  body: string;
  phone: string;
  patientName?: string;
  appointmentId?: string;
  createdAt: string;
}

export interface ClinicWhatsAppStatus {
  state: ClinicWhatsAppLinkState;
  phone?: string;
  qr?: string;
  error?: string;
  replies: ClinicWhatsAppReply[];
}
