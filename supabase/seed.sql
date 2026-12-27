-- Repeatable seed data for public service categories.
-- Run only after all migrations have been applied.

insert into public.service_categories (name, description, icon, is_active)
values
  ('Electrician','Electrical installation and repair','bolt',true),
  ('Plumber','Piping, taps and drainage repair','water',true),
  ('Carpenter','Furniture and woodwork','hammer',true),
  ('AC Technician','Air conditioner installation and repair','snowflake',true),
  ('House Cleaning','Home and office cleaning','broom',true),
  ('Painter','Interior and exterior painting','paintbrush',true),
  ('Appliance Repair','Home appliance diagnosis and repair','tools',true),
  ('Mechanic','Vehicle repair and maintenance','wrench',true),
  ('Welder','Metal welding and fabrication','flame',true),
  ('Mason','Brickwork and construction','brick',true),
  ('Gardener','Garden maintenance and landscaping','leaf',true),
  ('CCTV Technician','CCTV installation and service','camera',true),
  ('Computer Repair','Computer and laptop repair','laptop',true),
  ('RO Water Purifier Repair','RO installation and filter service','droplet',true),
  ('Pest Control','Residential pest control','bug',true),
  ('Packers and Movers','Packing, loading and relocation','truck',true),
  ('Home Tutor','Private home tutoring','book',true),
  ('Driver','Personal and local driving','car',true),
  ('Cook','Cooking and kitchen assistance','utensils',true),
  ('General Labour','General on-demand labour','hardhat',true)
on conflict (name) do update set
  description = excluded.description,
  icon = excluded.icon,
  is_active = true;
