\set ON_ERROR_STOP on

CREATE TEMP TABLE customers (
    customer_id integer PRIMARY KEY,
    customer_name varchar(40) NOT NULL
);
CREATE TEMP TABLE orders (
    order_id integer PRIMARY KEY,
    customer_id integer,
    ordered_at timestamp NOT NULL,
    total numeric(10,2) NOT NULL,
    status varchar(10) NOT NULL
);
INSERT INTO customers VALUES (1, 'Ana'), (2, 'Ben'), (3, 'Peter');
INSERT INTO orders VALUES
    (101, 1, '2026-11-01', 40, 'Paid'),
    (102, 1, '2026-11-02', 40, 'Pending'),
    (103, 2, '2026-11-03', 20, 'Paid'),
    (104, NULL, '2025-12-01', 10, 'Paid');

SELECT c.customer_name, o.order_id
FROM customers AS c
INNER JOIN orders AS o ON o.customer_id = c.customer_id
ORDER BY c.customer_id, o.order_id;
DO $$
BEGIN
    IF (SELECT count(*) FROM customers c JOIN orders o ON o.customer_id = c.customer_id) <> 3
        OR (SELECT count(*) FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id) <> 4
        OR (SELECT count(*) FROM customers c FULL JOIN orders o ON o.customer_id = c.customer_id) <> 5
        OR (SELECT count(*) FROM customers CROSS JOIN orders) <> 12 THEN
        RAISE EXCEPTION 'Join cardinalities differ.';
    END IF;
    RAISE NOTICE 'PASS: inner, left, full, and cross join cardinalities';
END $$;

DO $$
BEGIN
    IF (SELECT count(*) FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id
        WHERE o.status = 'Paid') <> 2
        OR (SELECT count(*) FROM customers c LEFT JOIN orders o
        ON o.customer_id = c.customer_id AND o.status = 'Paid') <> 3 THEN
        RAISE EXCEPTION 'WHERE versus ON filtering differs.';
    END IF;
    RAISE NOTICE 'PASS: right-side WHERE filter versus LEFT JOIN ON filter';
END $$;

CREATE TEMP TABLE spending AS
SELECT customer_id, sum(total) AS amount
FROM orders
WHERE ordered_at >= TIMESTAMP '2026-01-01' AND ordered_at < TIMESTAMP '2027-01-01'
GROUP BY customer_id
HAVING sum(total) > 60;
DO $$
BEGIN
    IF (SELECT count(*) FROM spending) <> 1
        OR NOT EXISTS (SELECT 1 FROM spending WHERE customer_id = 1 AND amount = 80) THEN
        RAISE EXCEPTION 'Grouped spending differs.';
    END IF;
    RAISE NOTICE 'PASS: WHERE selects rows before HAVING filters group totals';
END $$;

DO $$
BEGIN
    IF (SELECT count(*) FROM customers c WHERE EXISTS
        (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)) <> 2
        OR (SELECT count(*) FROM customers WHERE customer_id IN (SELECT customer_id FROM orders)) <> 2
        OR NOT EXISTS (SELECT 1 FROM customers c WHERE c.customer_id = 3 AND NOT EXISTS
        (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id))
        OR (SELECT count(*) FROM customers WHERE customer_id NOT IN (SELECT customer_id FROM orders)) <> 0 THEN
        RAISE EXCEPTION 'Existence or NULL behavior differs.';
    END IF;
    RAISE NOTICE 'PASS: EXISTS, IN, NOT EXISTS, and the NOT IN NULL trap';
END $$;

CREATE TEMP TABLE ranked AS
SELECT order_id,
    row_number() OVER (ORDER BY total DESC, order_id) AS position,
    rank() OVER (ORDER BY total DESC) AS spending_rank,
    sum(total) OVER (PARTITION BY customer_id) AS customer_total
FROM orders;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM ranked WHERE order_id = 101 AND position = 1 AND spending_rank = 1 AND customer_total = 80)
        OR NOT EXISTS (SELECT 1 FROM ranked WHERE order_id = 102 AND position = 2 AND spending_rank = 1)
        OR NOT EXISTS (SELECT 1 FROM ranked WHERE order_id = 103 AND position = 3 AND spending_rank = 3) THEN
        RAISE EXCEPTION 'Window results differ.';
    END IF;
    RAISE NOTICE 'PASS: window functions retain rows, number deterministically, and preserve ties';
END $$;

CREATE TEMP TABLE cte_result AS
WITH customer_totals AS (
    SELECT customer_id, sum(total) AS amount FROM orders GROUP BY customer_id
)
SELECT customer_id, amount FROM customer_totals WHERE amount > 60;
DO $$
BEGIN
    IF (SELECT count(*) FROM cte_result) <> 1 OR EXISTS (
        SELECT customer_id, amount FROM cte_result
        EXCEPT SELECT customer_id, sum(total) FROM orders GROUP BY customer_id HAVING sum(total) > 60
    ) THEN
        RAISE EXCEPTION 'CTE results differ.';
    END IF;
    RAISE NOTICE 'PASS: CTE result is reusable after explicit temporary-table materialization';
END $$;

CREATE INDEX ix_customer_date ON orders (customer_id, ordered_at) INCLUDE (total);
CREATE INDEX ix_paid_date ON orders (ordered_at) INCLUDE (customer_id, total) WHERE status = 'Paid';
ANALYZE orders;
DO $$
BEGIN
    IF (SELECT count(*) FROM orders
        WHERE ordered_at >= TIMESTAMP '2026-01-01' AND ordered_at < TIMESTAMP '2027-01-01') <> 3 THEN
        RAISE EXCEPTION 'Date range differs.';
    END IF;
    RAISE NOTICE 'PASS: composite/included/partial index syntax and half-open date range';
END $$;

CREATE TEMP TABLE order_lines (order_id integer NOT NULL, quantity integer NOT NULL, unit_price_at_purchase numeric(10,2) NOT NULL);
INSERT INTO order_lines VALUES (101, 2, 20);
DO $$
BEGIN
    IF (SELECT sum(quantity * unit_price_at_purchase) FROM order_lines WHERE order_id = 101) <> 40 THEN
        RAISE EXCEPTION 'Historical price differs.';
    END IF;
    RAISE NOTICE 'PASS: purchase-time price is an explicit historical fact';
END $$;

CREATE TEMP TABLE stock (product_id integer PRIMARY KEY, quantity integer NOT NULL CHECK (quantity >= 0));
INSERT INTO stock VALUES (1, 5);
BEGIN;
UPDATE stock SET quantity = quantity - 2 WHERE product_id = 1 AND quantity >= 2;
ROLLBACK;
DO $$
BEGIN
    IF (SELECT quantity FROM stock WHERE product_id = 1) <> 5 THEN
        RAISE EXCEPTION 'Rollback did not restore stock.';
    END IF;
    RAISE NOTICE 'PASS: rollback restores the stock change';
END $$;

BEGIN;
DO $$
DECLARE affected integer;
BEGIN
    UPDATE stock SET quantity = quantity - 6 WHERE product_id = 1 AND quantity >= 6;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected <> 0 THEN
        RAISE EXCEPTION 'Overselling was accepted.';
    END IF;
    UPDATE stock SET quantity = quantity - 2 WHERE product_id = 1 AND quantity >= 2;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected <> 1 OR (SELECT quantity FROM stock WHERE product_id = 1) <> 3 THEN
        RAISE EXCEPTION 'Conditional decrement differs.';
    END IF;
    RAISE NOTICE 'PASS: conditional UPDATE rejects insufficient stock';
END $$;
ROLLBACK;

\echo 'All 10 check groups passed. Only session-local temporary tables were used.'
