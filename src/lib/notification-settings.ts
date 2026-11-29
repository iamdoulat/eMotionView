export type WhatsAppProvider = 'whatsapp_cloud_api' | 'twilio' | 'ultramsg' | 'generic_webhook';
export type SMSProvider = 'bulksmsbd' | 'greenweb' | 'twilio' | 'ssl_wireless';

export interface SMTPSettings {
  enabled: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromName: string;
  fromEmail: string;
  replyTo?: string;
}

export interface WhatsAppSettings {
  enabled: boolean;
  provider: WhatsAppProvider;
  apiUrl: string;
  apiKey: string;
  phoneNumberId: string;
  accountSid?: string;
}

export interface SMSSettings {
  enabled: boolean;
  provider: SMSProvider;
  apiUrl: string;
  apiKey: string;
  senderId: string;
}

export interface EventNotificationChannel {
  customerEmail: boolean;
  customerWhatsApp: boolean;
  customerSMS: boolean;
  adminEmail: boolean;
  adminWhatsApp: boolean;
  adminSMS: boolean;
}

export interface EventMatrixSettings {
  orderPlaced: EventNotificationChannel;
  orderShipped: EventNotificationChannel;
  orderDelivered: EventNotificationChannel;
  orderCancelled: EventNotificationChannel;
  stockAlert: {
    adminEmail: boolean;
    adminWhatsApp: boolean;
  };
  adminEmailRecipient: string;
  adminWhatsAppRecipient: string;
  adminSMSRecipient: string;
}

export interface NotificationSettings {
  smtp: SMTPSettings;
  whatsapp: WhatsAppSettings;
  sms: SMSSettings;
  events: EventMatrixSettings;
  updatedAt?: string;
}

export const defaultNotificationSettings: NotificationSettings = {
  smtp: {
    enabled: true,
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
    user: 'notifications@motionview.com.bd',
    pass: '',
    fromName: 'eMotionView Store',
    fromEmail: 'orders@motionview.com.bd',
    replyTo: 'info@motionview.com.bd',
  },
  whatsapp: {
    enabled: true,
    provider: 'whatsapp_cloud_api',
    apiUrl: 'https://graph.facebook.com/v21.0',
    apiKey: '',
    phoneNumberId: '',
  },
  sms: {
    enabled: true,
    provider: 'bulksmsbd',
    apiUrl: 'http://bulksmsbd.net/api/smsapi',
    apiKey: '',
    senderId: 'eMotionView',
  },
  events: {
    orderPlaced: {
      customerEmail: true,
      customerWhatsApp: true,
      customerSMS: true,
      adminEmail: true,
      adminWhatsApp: true,
      adminSMS: false,
    },
    orderShipped: {
      customerEmail: true,
      customerWhatsApp: true,
      customerSMS: true,
      adminEmail: false,
      adminWhatsApp: false,
      adminSMS: false,
    },
    orderDelivered: {
      customerEmail: true,
      customerWhatsApp: true,
      customerSMS: true,
      adminEmail: false,
      adminWhatsApp: false,
      adminSMS: false,
    },
    orderCancelled: {
      customerEmail: true,
      customerWhatsApp: true,
      customerSMS: false,
      adminEmail: true,
      adminWhatsApp: true,
      adminSMS: false,
    },
    stockAlert: {
      adminEmail: true,
      adminWhatsApp: true,
    },
    adminEmailRecipient: 'orders@motionview.com.bd',
    adminWhatsAppRecipient: '+8801851046320',
    adminSMSRecipient: '+8801851046320',
  },
};
