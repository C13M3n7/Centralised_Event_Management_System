import QRCode from 'qrcode';
import { encryptData } from '../utils/encryption';

export async function generateQRCode(ticketData: any): Promise<string> {
  if (!ticketData.paymentId) {
    throw new Error('Missing paymentId for QR code generation');
  }
  const encryptedData = encryptData({
    paymentId: ticketData.paymentId,
    timestamp: Date.now()
  });
  return await QRCode.toDataURL(encryptedData, {
    errorCorrectionLevel: 'L',
    margin: 2,
    width: 300
  });
}