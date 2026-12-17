INSERT INTO invoice_items(parent_id,line_no,product_id,description,qty,unit_cents)
SELECT p.id,j.pos,j.product_id,j.label,j.quantity,ROUND(j.price*100)
FROM invoices p
JOIN JSON_TABLE(p.snapshot, '$.invoiceItems[*]' COLUMNS(
    pos FOR ORDINALITY,
    product_id VARCHAR(64) PATH '$.stockId',
    label TEXT PATH '$.description' ERROR ON EMPTY ERROR ON ERROR,
    quantity INT PATH '$.qty' ERROR ON EMPTY ERROR ON ERROR,
    price DECIMAL(12,2) PATH '$.unit' ERROR ON EMPTY ERROR ON ERROR
)) j ON TRUE
LEFT JOIN invoice_items existing ON existing.parent_id=p.id AND existing.line_no=j.pos
WHERE existing.parent_id IS NULL
