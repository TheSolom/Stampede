-- Dev-only credentials. One role and one database per service (least privilege).
-- Real secrets never go in this file (plan, Appendix E).
CREATE ROLE booking_svc LOGIN PASSWORD 'booking_dev';
CREATE ROLE payment_svc LOGIN PASSWORD 'payment_dev';
CREATE ROLE catalog_svc LOGIN PASSWORD 'catalog_dev';

CREATE DATABASE booking OWNER booking_svc;
CREATE DATABASE payment OWNER payment_svc;
CREATE DATABASE catalog OWNER catalog_svc;
