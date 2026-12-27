-- What a place to eat is known for, in the same words the assistant's structure uses.
ALTER TABLE restaurant ADD COLUMN tags text[] NOT NULL DEFAULT '{}'
  CONSTRAINT restaurant_tags_check CHECK (tags <@ ARRAY['HOTPOT','COFFEE','GRILL','BROKEN_RICE','NOODLES','VEGETARIAN','SEAFOOD','EUROPEAN']);

-- One-time labels for rows already stored, from their written specialty. The first tag is the main one.
UPDATE restaurant SET tags=CASE
  WHEN cuisine IN ('Trà, cà phê và ăn nhẹ','Món Việt và cà phê') THEN ARRAY['COFFEE']
  WHEN cuisine IN ('Lẩu và món Việt','Lẩu, món Việt') THEN ARRAY['HOTPOT']
  WHEN cuisine='Lẩu cá kèo' THEN ARRAY['HOTPOT']
  WHEN cuisine IN ('Đồ nướng','Cá nướng') THEN ARRAY['GRILL']
  WHEN cuisine='Hải sản, đồ nướng' THEN ARRAY['SEAFOOD','GRILL']
  WHEN cuisine='Cơm tấm' THEN ARRAY['BROKEN_RICE']
  WHEN cuisine IN ('Bún chả','Bún chả cá','Bún mắm','Bún đậu','Bún, phở và món Việt','Phở','Phở bò') THEN ARRAY['NOODLES']
  WHEN cuisine='Phở, hải sản' THEN ARRAY['NOODLES','SEAFOOD']
  WHEN cuisine IN ('Món chay','Món Việt, món chay') THEN ARRAY['VEGETARIAN']
  WHEN cuisine IN ('Hải sản','Hải sản, cơm Việt','Hải sản, món Việt','Món Việt, hải sản','Ốc, hải sản') THEN ARRAY['SEAFOOD']
  WHEN cuisine IN ('Món Việt và Âu','Pizza, món Ý') THEN ARRAY['EUROPEAN']
  ELSE tags END;

-- A flower garden is a sight, so the sights may carry FLOWERS too.
ALTER TABLE attraction DROP CONSTRAINT IF EXISTS attraction_tags_check;
ALTER TABLE attraction ADD CONSTRAINT attraction_tags_check CHECK (cardinality(tags) BETWEEN 1 AND 3
  AND tags <@ ARRAY['NATURE','CULTURE','ARCHITECTURE','SPIRITUAL','RELAX','SHOPPING','FLOWERS']);
UPDATE attraction SET tags=array_append(tags,'FLOWERS') WHERE name='Vườn hoa thành phố' AND cardinality(tags)<3 AND NOT 'FLOWERS'=ANY(tags);
