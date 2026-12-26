-- Semilla idempotente de Estados de Partido (SPEC-019)
-- Estados base para el motor DAG de torneos y seguimiento en RecordStatusMatch

INSERT INTO MatchStatus (statusName, statusDescription) VALUES
    ('PENDING', 'Partido programado pendiente por jugar'),
    ('IN_PROGRESS', 'Partido en curso'),
    ('COMPLETED', 'Partido finalizado normalmente'),
    ('WALKOVER', 'Partido resuelto por incomparecencia (Walkover)'),
    ('RETIRED', 'Partido finalizado por retiro de un participante'),
    ('BYE', 'Pase directo automático sin rival'),
    ('CANCELLED', 'Partido cancelado')
ON CONFLICT (statusName) DO NOTHING;
