export const NotificationSource = {
    SYSTEM: 'SYSTEM',
    EXTERNAL: 'EXTERNAL',
    ADMIN: 'ADMIN',
} as const;
export type NotificationSource =
    (typeof NotificationSource)[keyof typeof NotificationSource];

export const NotificationType = {
    DEVICE_ADDED: 'DEVICE_ADDED',
    DEVICE_REMOVED: 'DEVICE_REMOVED',
    DEVICE_LIMIT_BLOCKED: 'DEVICE_LIMIT_BLOCKED',
    EXTERNAL_ALERT: 'EXTERNAL_ALERT',
    ADMIN_NOTICE: 'ADMIN_NOTICE',
    CHOICE_LIST: 'CHOICE_LIST',
    VIDEO_ADDED: 'VIDEO_ADDED',
} as const;
export type NotificationType =
    (typeof NotificationType)[keyof typeof NotificationType];
