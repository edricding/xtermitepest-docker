INSERT IGNORE INTO settings(name,config) VALUES ('site',JSON_OBJECT(
  'company',JSON_OBJECT('name','X Termite & Pest Control','abn','38144022175','phone','0433458491','email','xtermiteandpest@gmail.com'),
  'invoiceTerms',7,'revision',UUID(),
  'modules',CAST('{"top":true,"services":true,"availability":true,"why-us":true,"agents":true,"contact":true}' AS JSON)
))
