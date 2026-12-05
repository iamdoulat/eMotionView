import {
  type NotificationTemplates,
  defaultNotificationTemplates,
} from '@/lib/notification-templates';

export type { NotificationTemplates };
export { defaultNotificationTemplates };

export type WhatsAppProvider = 'bipsms' | 'whatsapp_cloud_api' | 'twilio';
export type SMSProvider = 'bipsms' | 'bulksmsbd' | 'greenweb' | 'twilio' | 'ssl_wireless';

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
  orderPending: EventNotificationChannel;
  orderProcessing: EventNotificationChannel;
  orderShipped: EventNotificationChannel;
  orderDelivered: EventNotificationChannel;
  orderCancelled: EventNotificationChannel;
  newAccount: EventNotificationChannel;
  passwordReset: EventNotificationChannel;
  lowStock: EventNotificationChannel;
  abandonedCart: EventNotificationChannel;
  wishlistReminder: EventNotificationChannel;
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
  templates: NotificationTemplates;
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
    provider: 'bipsms',
    apiUrl: 'https://my.bipsms.com/api/v1/messages/whatsapp',
    apiKey: '',
    phoneNumberId: '',
  },
  sms: {
    enabled: true,
    provider: 'bipsms',
    apiUrl: 'https://my.bipsms.com/api/v1/messages/sms',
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
    orderPending: {
      customerEmail: true,
      customerWhatsApp: true,
      customerSMS: true,
      adminEmail: false,
      adminWhatsApp: false,
      adminSMS: false,
    },
    orderProcessing: {
      customerEmail: true,
      customerWhatsApp: true,
      customerSMS: true,
      adminEmail: false,
      adminWhatsApp: false,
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
    newAccount: {
      customerEmail: true,
      customerWhatsApp: true,
      customerSMS: true,
      adminEmail: true,
      adminWhatsApp: false,
      adminSMS: false,
    },
    passwordReset: {
      customerEmail: true,
      customerWhatsApp: false,
      customerSMS: false,
      adminEmail: false,
      adminWhatsApp: false,
      adminSMS: false,
    },
    lowStock: {
      customerEmail: false,
      customerWhatsApp: false,
      customerSMS: false,
      adminEmail: true,
      adminWhatsApp: true,
      adminSMS: true,
    },
    abandonedCart: {
      customerEmail: true,
      customerWhatsApp: true,
      customerSMS: true,
      adminEmail: false,
      adminWhatsApp: false,
      adminSMS: false,
    },
    wishlistReminder: {
      customerEmail: true,
      customerWhatsApp: true,
      customerSMS: false,
      adminEmail: false,
      adminWhatsApp: false,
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
  templates: defaultNotificationTemplates,
};
