# SQL Server and PostgreSQL: queries under pressure | Part 1/4

Why does Ana appear twice in a customer report, while Peter disappears?

Before tuning a query, decide what one result row should represent.

76\. What do the different joins return?

Imagine three customers: Ana, Ben, and Peter.
Ana has two orders, Ben has one, and Peter has none. A fourth order belongs to a guest, with no customer ID.

• INNER JOIN keeps matching pairs: three rows. Ana appears twice.
• LEFT JOIN keeps every customer: four rows, including Peter with NULL order columns.
• RIGHT JOIN keeps every row from the right side instead.
• FULL OUTER JOIN also keeps the guest order: five rows.
• CROSS JOIN makes every possible pair: 3 × 4 = 12 rows.

A repeated customer is not necessarily a duplicate bug. It may be the correct result for one row per order.

77\. WHERE or HAVING?

WHERE filters individual rows before grouping.
HAVING filters the groups after aggregation.

📝 Example:
Keep orders placed in 2026 with WHERE.
Group them by customer.
Keep customers whose SUM(total) exceeds 60 with HAVING.

Watch outer joins too. After a LEFT JOIN, WHERE o.status = 'Paid' removes Peter because Peter's order columns are NULL.

If you need every customer with their paid orders when available, put that right-side status condition in the JOIN's ON clause.

78\. EXISTS, IN, or a join?

EXISTS asks: "Does this customer have at least one order?"
Ana appears once, even with two orders.

IN asks whether a value belongs to a set.
A join is useful when you need matching order details.

📝 Example:
WHERE EXISTS (
  SELECT 1 FROM orders o
  WHERE o.customer_id = c.customer_id
)

For customers without orders, correlated NOT EXISTS returns Peter.

Be careful with NOT IN: if its subquery includes NULL, comparisons can become unknown and exclude rows you expected. Our guest order creates exactly that trap.

EXISTS is not automatically faster than IN. Choose the meaning first, then inspect the plan.

📌 Interview takeaway:
"I define the result row, preserve unmatched rows deliberately, and distinguish matching details from checking existence."

➡️ Next: keeping order details while calculating totals and rankings.

Examples and deeper explanations:
https://github.com/danielbrazil/linkedin-content-plan/blob/main/Sql_Server_PostgreSql_Queries_Under_Pressure.md

#SQL #SQLServer #PostgreSQL
