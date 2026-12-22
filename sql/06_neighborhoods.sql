-- Replace the generic category set with context-aware marketplace types.
ALTER TABLE places MODIFY space_type
  ENUM('private_home','garage','lot','campus','private_garage','gym_fitness','business_visitor','community_venue')
  NOT NULL DEFAULT 'private_home';
UPDATE places SET space_type='private_garage' WHERE space_type='garage';
UPDATE places SET space_type='private_home' WHERE space_type='lot';
ALTER TABLE places MODIFY space_type
  ENUM('private_home','private_garage','gym_fitness','business_visitor','campus','community_venue')
  NOT NULL DEFAULT 'private_home';
UPDATE places SET name='BMSIT Student Bay', space_type='campus'
  WHERE name='BMSIT Campus Parking';
UPDATE places SET name='Avalahalli Greenview Garage', space_type='private_garage'
  WHERE name='Avalahalli Garage';
UPDATE places SET name='Nagenahalli Strength Lab', space_type='gym_fitness'
  WHERE name='Nagenahalli Court';
