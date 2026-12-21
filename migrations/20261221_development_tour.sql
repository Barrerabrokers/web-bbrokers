ALTER TABLE developments ADD COLUMN IF NOT EXISTS virtual_tour jsonb NOT NULL DEFAULT '{}'::jsonb;
INSERT INTO developments(name,slug,description,location,address,visibility,virtual_tour)
VALUES ('Newbery Place','newbery-place','','Belgrano','Av. Jorge Newbery 2510','agents',
 '{"tourActivo":true,"tourUrlExterna":"https://newberyplace.landventures.com.ar/","escenas":[]}')
ON CONFLICT (slug) DO NOTHING;
