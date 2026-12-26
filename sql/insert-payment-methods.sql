-- Semilla idempotente de Métodos de Pago (SPEC-016)
INSERT INTO PaymentMethod (typeMethod) VALUES
    ('Zelle'),
    ('Pago Móvil'),
    ('Efectivo USD'),
    ('Transferencia Bancaria')
ON CONFLICT (typeMethod) DO NOTHING;
