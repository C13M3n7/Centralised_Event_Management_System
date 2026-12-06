export interface TableQR {
  id: string;
  tableNumber: string;
  qrCodeUrl: string;
  qrCodeData: string;
  eventId: string;
  eventName: string;
  createdAt: Date;
  updatedAt: Date;
  isActive: boolean;
  scannedCount?: number;
  lastScannedAt?: Date;
  createdBy: string; // Admin user ID
}

export interface CreateTableQRData {
  tableNumber: string;
  eventId: string;
  eventName: string;
  createdBy: string;
}