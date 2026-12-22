-- Marketplace metadata added after the original teaching seed.
UPDATE places SET space_type='campus' WHERE name LIKE '%Campus%';
UPDATE places SET space_type='private_garage' WHERE name LIKE '%Garage%';
