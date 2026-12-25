export interface CreatePaymentDto {
    paymentAmount: number;
    paymentDate: Date;
    bolivarExchange: number;
    transmitter: string;
    receptor: string;
    badge: string;
    paymentMethod_payMetKey: number;
    account_accountKey: number;
}
