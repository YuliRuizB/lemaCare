import { Injectable } from '@angular/core';
import { collection, doc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db } from '../firebase';

export interface PaymentRecord {
  id: string;
  customerId: string;
  customerUid: string;
  branchId: string;
  branchName: string;
  residentId: string;
  residentName: string;
  calendarMonthId: string;
  calendarMonthLabel: string;
  concept: string;
  paymentItems?: Array<{
    type: string;
    label: string;
    amount: number;
    additionalCostId?: string;
    isProportional?: boolean;
  }>;
  roomType: string;
  admissionDate: string;
  paymentMethod: string;
  paymentDate: string;
  dueDate: string;
  extensionDate: string;
  baseAmount: number;
  penaltyAmount: number;
  totalAmount: number;
  isProportional: boolean;
  isPartial?: boolean;
  active: boolean;
}

export interface SavePaymentRequest {
  id: string;
  customerId: string;
  customerUid: string;
  createdBy: string;
  createdByName: string;
  payment: Omit<PaymentRecord, 'id' | 'customerId' | 'customerUid' | 'active'>;
}

@Injectable({ providedIn: 'root' })
export class PaymentService {
  private readonly paymentsCollection = 'payments';

  async getPayments(customerId: string): Promise<PaymentRecord[]> {
    const paymentsQuery = query(collection(db, this.paymentsCollection), where('customerId', '==', customerId));
    const snapshot = await getDocs(paymentsQuery);

    return snapshot.docs
      .map((paymentDoc) => ({
        id: paymentDoc.id,
        ...paymentDoc.data(),
      }) as PaymentRecord)
      .filter((payment) => payment.active !== false);
  }

  async savePayment(request: SavePaymentRequest): Promise<string> {
    const paymentRef = doc(db, this.paymentsCollection, request.id);

    await setDoc(
      paymentRef,
      {
        id: request.id,
        customerId: request.customerId,
        customerUid: request.customerUid,
        active: true,
        createdBy: request.createdBy,
        createdByName: request.createdByName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        ...request.payment,
      },
      { merge: true },
    );

    return paymentRef.id;
  }
}
