SET NOCOUNT ON;
SET XACT_ABORT ON;
SET ANSI_NULLS ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET QUOTED_IDENTIFIER ON;
SET NUMERIC_ROUNDABORT OFF;

CREATE TABLE #Customers (
    CustomerId int NOT NULL PRIMARY KEY,
    CustomerName varchar(40) NOT NULL
);
CREATE TABLE #Orders (
    OrderId int NOT NULL PRIMARY KEY CLUSTERED,
    CustomerId int NULL,
    OrderedAt datetime2 NOT NULL,
    Total decimal(10,2) NOT NULL,
    Status varchar(10) NOT NULL
);
INSERT INTO #Customers VALUES (1, 'Ana'), (2, 'Ben'), (3, 'Peter');
INSERT INTO #Orders VALUES
    (101, 1, '20261101', 40, 'Paid'),
    (102, 1, '20261102', 40, 'Pending'),
    (103, 2, '20261103', 20, 'Paid'),
    (104, NULL, '20251201', 10, 'Paid');

SELECT c.CustomerName, o.OrderId
FROM #Customers AS c
INNER JOIN #Orders AS o ON o.CustomerId = c.CustomerId
ORDER BY c.CustomerId, o.OrderId;
IF (SELECT COUNT(*) FROM #Customers c JOIN #Orders o ON o.CustomerId = c.CustomerId) <> 3
    THROW 50001, 'INNER JOIN result differs.', 1;
IF (SELECT COUNT(*) FROM #Customers c LEFT JOIN #Orders o ON o.CustomerId = c.CustomerId) <> 4
    THROW 50002, 'LEFT JOIN result differs.', 1;
IF (SELECT COUNT(*) FROM #Customers c FULL JOIN #Orders o ON o.CustomerId = c.CustomerId) <> 5
    THROW 50003, 'FULL JOIN result differs.', 1;
IF (SELECT COUNT(*) FROM #Customers CROSS JOIN #Orders) <> 12
    THROW 50004, 'CROSS JOIN result differs.', 1;
PRINT 'PASS: inner, left, full, and cross join cardinalities';

IF (SELECT COUNT(*) FROM #Customers c
    LEFT JOIN #Orders o ON o.CustomerId = c.CustomerId
    WHERE o.Status = 'Paid') <> 2
    THROW 50005, 'WHERE filter result differs.', 1;
IF (SELECT COUNT(*) FROM #Customers c
    LEFT JOIN #Orders o ON o.CustomerId = c.CustomerId AND o.Status = 'Paid') <> 3
    THROW 50006, 'ON filter did not preserve the unmatched customer.', 1;
PRINT 'PASS: right-side WHERE filter versus LEFT JOIN ON filter';

SELECT CustomerId, SUM(Total) AS Spending
INTO #Spending
FROM #Orders
WHERE OrderedAt >= '20260101' AND OrderedAt < '20270101'
GROUP BY CustomerId
HAVING SUM(Total) > 60;
IF (SELECT COUNT(*) FROM #Spending) <> 1
    THROW 50007, 'HAVING result count differs.', 1;
IF NOT EXISTS (SELECT 1 FROM #Spending WHERE CustomerId = 1 AND Spending = 80)
    THROW 50008, 'HAVING aggregate differs.', 1;
PRINT 'PASS: WHERE selects rows before HAVING filters group totals';

IF (SELECT COUNT(*) FROM #Customers c WHERE EXISTS
    (SELECT 1 FROM #Orders o WHERE o.CustomerId = c.CustomerId)) <> 2
    THROW 50009, 'EXISTS duplicated customers.', 1;
IF (SELECT COUNT(*) FROM #Customers WHERE CustomerId IN
    (SELECT CustomerId FROM #Orders)) <> 2
    THROW 50010, 'IN membership result differs.', 1;
IF NOT EXISTS (SELECT 1 FROM #Customers c WHERE c.CustomerId = 3 AND NOT EXISTS
    (SELECT 1 FROM #Orders o WHERE o.CustomerId = c.CustomerId))
    THROW 50011, 'NOT EXISTS missed the customer without orders.', 1;
IF (SELECT COUNT(*) FROM #Customers WHERE CustomerId NOT IN
    (SELECT CustomerId FROM #Orders)) <> 0
    THROW 50012, 'Expected the deliberate NOT IN NULL trap.', 1;
PRINT 'PASS: EXISTS, IN, NOT EXISTS, and the NOT IN NULL trap';

SELECT OrderId,
    ROW_NUMBER() OVER (ORDER BY Total DESC, OrderId) AS Position,
    RANK() OVER (ORDER BY Total DESC) AS SpendingRank,
    SUM(Total) OVER (PARTITION BY CustomerId) AS CustomerTotal
INTO #Ranked
FROM #Orders;
IF NOT EXISTS (SELECT 1 FROM #Ranked WHERE OrderId = 101 AND Position = 1 AND SpendingRank = 1 AND CustomerTotal = 80)
    THROW 50013, 'First window result differs.', 1;
IF NOT EXISTS (SELECT 1 FROM #Ranked WHERE OrderId = 102 AND Position = 2 AND SpendingRank = 1)
    THROW 50014, 'Tied rank was lost.', 1;
IF NOT EXISTS (SELECT 1 FROM #Ranked WHERE OrderId = 103 AND Position = 3 AND SpendingRank = 3)
    THROW 50015, 'Expected rank gap after a tie.', 1;
PRINT 'PASS: window functions retain rows, number deterministically, and preserve ties';

;WITH CustomerTotals AS (
    SELECT CustomerId, SUM(Total) AS Spending
    FROM #Orders
    GROUP BY CustomerId
)
SELECT CustomerId, Spending INTO #CteResult
FROM CustomerTotals WHERE Spending > 60;
IF EXISTS (SELECT CustomerId, Spending FROM #CteResult
    EXCEPT SELECT CustomerId, SUM(Total) FROM #Orders GROUP BY CustomerId HAVING SUM(Total) > 60)
    OR (SELECT COUNT(*) FROM #CteResult) <> 1
    THROW 50016, 'CTE and grouped subquery results differ.', 1;
PRINT 'PASS: CTE result is reusable after explicit temporary-table materialization';

CREATE INDEX IX_Customer_Date ON #Orders (CustomerId, OrderedAt) INCLUDE (Total);
CREATE INDEX IX_Paid_Date ON #Orders (OrderedAt) INCLUDE (CustomerId, Total) WHERE Status = 'Paid';
IF (SELECT COUNT(*) FROM #Orders WHERE OrderedAt >= '20260101' AND OrderedAt < '20270101') <> 3
    THROW 50017, 'Half-open date range differs.', 1;
PRINT 'PASS: composite/included/filtered index syntax and half-open date range';

CREATE TABLE #OrderLines (OrderId int NOT NULL, Quantity int NOT NULL, UnitPriceAtPurchase decimal(10,2) NOT NULL);
INSERT INTO #OrderLines VALUES (101, 2, 20);
IF (SELECT SUM(Quantity * UnitPriceAtPurchase) FROM #OrderLines WHERE OrderId = 101) <> 40
    THROW 50018, 'Historical line-price calculation differs.', 1;
PRINT 'PASS: purchase-time price is an explicit historical fact';

CREATE TABLE #Stock (ProductId int PRIMARY KEY, Quantity int NOT NULL CHECK (Quantity >= 0));
INSERT INTO #Stock VALUES (1, 5);
BEGIN TRANSACTION;
UPDATE #Stock SET Quantity = Quantity - 2 WHERE ProductId = 1 AND Quantity >= 2;
IF @@ROWCOUNT <> 1
    THROW 50019, 'Valid stock decrement failed.', 1;
ROLLBACK TRANSACTION;
IF (SELECT Quantity FROM #Stock WHERE ProductId = 1) <> 5
    THROW 50020, 'Rollback did not restore stock.', 1;
PRINT 'PASS: rollback restores the stock change';

BEGIN TRANSACTION;
UPDATE #Stock SET Quantity = Quantity - 6 WHERE ProductId = 1 AND Quantity >= 6;
IF @@ROWCOUNT <> 0
    THROW 50021, 'Overselling was accepted.', 1;
UPDATE #Stock SET Quantity = Quantity - 2 WHERE ProductId = 1 AND Quantity >= 2;
IF @@ROWCOUNT <> 1 OR (SELECT Quantity FROM #Stock WHERE ProductId = 1) <> 3
    THROW 50022, 'Conditional decrement differs.', 1;
ROLLBACK TRANSACTION;
PRINT 'PASS: conditional UPDATE rejects insufficient stock';

PRINT 'All 10 check groups passed. Only session-local temporary tables were used.';
