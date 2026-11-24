# SQL Server and PostgreSQL: queries under pressure | Part 2/4

You need each order AND its customer's total spending. Must you lose the order details?

79\. Window functions or GROUP BY?

GROUP BY puts rows with the same customer ID into a group. SUM adds their amounts, returning one total per customer.

📝 Example:
Ana has orders 101 and 102, each worth 40.

SELECT customer_id, SUM(total) AS spending
FROM orders
GROUP BY customer_id;

Ana's two orders become ONE result row: customer 1, spending 80. The individual order IDs are no longer shown.

A window function keeps the order rows:
SUM(total) OVER (PARTITION BY customer_id)

Order 101: amount 40, customer total 80.
Order 102: amount 40, customer total 80.

For order totals 40, 40, 20:
• ROW_NUMBER gives positions 1, 2, 3.
• RANK gives ranks 1, 1, 3: tied totals share first place.

Use order ID to break ROW_NUMBER ties consistently. Keep it out of RANK's ordering if equal totals should share a rank. A final ORDER BY controls display order.

80\. CTE, subquery, or temporary table?

A CTE means Common Table Expression: a named query expression introduced with WITH, available to one statement.

A subquery is a query inside another query.
A temporary table stores rows for reuse across statements and can be indexed.

📝 Example:
Name a CTE "customer_totals", then select customers whose spending exceeds 60.

A CTE improves readability, not necessarily speed. SQL Server does not guarantee storage; PostgreSQL may combine an eligible CTE with the outer query or store its intermediate result.

Choose a temporary table when reuse justifies the extra writes.

81\. Normalize or denormalize?

Normalization: store Ana's current name once in Customers. Orders reference her customer ID. A name change updates one place.

Denormalization: also store Ana's calculated spending, 80, in a summary to avoid recalculating it on every dashboard read.

Reads may be simpler, but a refund must update or refresh the summary. Decide how stale it may be and how to repair missed updates.

A purchase-time price is a separate historical fact: today's catalog price must not rewrite yesterday's receipt.

📌 Interview takeaway:
"I preserve the detail the query needs, choose clear query structure, and make every stored summary's consistency rules explicit."

➡️ Next: what indexes do, and how to investigate a slow query.

Examples and deeper explanations:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/Sql_Server_PostgreSql_Queries_Under_Pressure.md

#SQL #SQLServer #PostgreSQL
