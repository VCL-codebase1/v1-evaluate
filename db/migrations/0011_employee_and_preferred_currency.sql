-- 0011: employee number on users + preferred client currency on sheets

alter table users add column if not exists employee_number text not null default '';

alter table estimate_sheets add column if not exists preferred_currency text not null default '';
