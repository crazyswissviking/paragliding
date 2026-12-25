-- Gleitschirm-Startplätze Island: Tabelle, Zugriffsregeln und Erstbefüllung (119 Startplätze).
-- Einmal im Supabase-Dashboard unter «SQL Editor» ausführen. Mehrfaches Ausführen schadet nicht:
-- Die Startplätze werden nur eingetragen, wenn die Tabelle noch leer ist. Deine Änderungen bleiben erhalten.
-- Die bestehende Tabelle «startplaetze» (andere App) wird nicht berührt.

begin;

create table if not exists public.island_startplaetze (
  id bigint generated always as identity primary key,
  name text not null check (length(trim(name)) > 0),
  lat double precision not null check (lat between 62 and 68),
  lng double precision not null check (lng between -26 and -12),
  richtungen smallint[] not null default '{}'   -- Wind AUS: 0 = N, 1 = NNO, 2 = NO … 15 = NNW
    check (richtungen <@ array[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]::smallint[]),
  aktiv boolean not null default true,          -- aus = auf der Karte unsichtbar
  beschreibung text,                            -- Deutsch
  beschreibung_en text,
  beschreibung_is text,
  schwierigkeit text check (schwierigkeit in ('leicht', 'mittel', 'schwer')),
  hoehe int,                                    -- m ü. M.
  zustieg text,
  parkplatz text,
  park_lat double precision,
  park_lng double precision,
  landeplatz text,
  gefahren text,
  bilder text[] not null default '{}',
  max_wind int check (max_wind between 1 and 100),   -- km/h, leer = Standard (25)
  max_boe int check (max_boe between 1 and 150),     -- km/h, leer = Standard (36)
  geprueft_am date,
  erstellt_am timestamptz not null default now(),
  aktualisiert_am timestamptz not null default now()
);

alter table public.island_startplaetze enable row level security;

-- Besucher sehen nur eingeschaltete Startplätze, ändern darf nur das angemeldete Admin-Konto.
drop policy if exists "aktive lesen" on public.island_startplaetze;
create policy "aktive lesen" on public.island_startplaetze for select to anon using (aktiv);
drop policy if exists "admin alles" on public.island_startplaetze;
create policy "admin alles" on public.island_startplaetze for all to authenticated using (true) with check (true);

grant select on public.island_startplaetze to anon;
grant select, insert, update, delete on public.island_startplaetze to authenticated;

-- Beschreibungen und Parkplätze (Englisch) stammen von Denis (PGICE), Übernahme mit seinem Einverständnis.
insert into public.island_startplaetze (name, lat, lng, richtungen, beschreibung_en, parkplatz, park_lat, park_lng)
select name, lat, lng, richtungen::smallint[], beschreibung_en, parkplatz, park_lat::double precision, park_lng::double precision
from (values
  ('Armannsfell', 64.308, -21.0622, '{7,8,9}', 'Behind the Service-Center in Thingvellir, Kaldárdals way', 'All vehicle access parking but prepare for a short hike up 200 meters.', 64.2998, -21.06886),
  ('Arnarnes við Skutulsfjörð', 66.0847, -23.0567, '{13,14,15}', null, null, null, null),
  ('Arnarstapi', 64.8363, -23.4766, '{7,8}', 'The view here is spectacular, waterfalls, mountains and the ocean. This site is not to be missed. Beware of powerful thermals.', 'All vehicle access parking. You park practically on the TO, short walk and you are ready to go.', 64.8393, -23.47469),
  ('Asfjall (Hafnarfjörður)', 64.0501, -21.9407, '{14}', null, null, null, null),
  ('Asklif near Egilsstaðir', 65.197, -14.6148, '{5}', 'Beware of the power line at the north side of this rock face.', 'Along the main road there will be a noticeable gravel spot where you can park.', 65.1975, -14.62255),
  ('Bjólfur, Seyðisfjörður', 65.2648, -14.0405, '{4}', null, null, null, null),
  ('Blafjoll', 63.9879, -21.6132, '{12,13,14}', 'In the wintertime this place is a ski resort. Blafjoll is flyable in west wind and maybe in N-W winds.', 'All vehicle access parking. You can also drive all the way up to TO if you have a jeep 4x4.', 63.9899, -21.62049),
  ('Bolungavik', 66.1476, -23.2591, '{2}', null, null, null, null),
  ('Bugsmúli, Gamlavík', 64.8973, -23.7458, '{0,1}', null, null, null, null),
  ('Burfell', 64.0824, -19.8154, '{0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15}', 'Flyable in all wind directions. A lot of black sand all around so a lot of possibilities for thermic flights.', 'Without 4x4: park here, about 2 hours walk. With 4x4 you can drive up to the TO (64.0854, -19.8111).', 64.1052, -19.79788),
  ('Burfell, Grimsnes', 64.0895, -20.9283, '{4,10}', 'Flyable in S-east and East winds', null, null, null),
  ('Bæjarfjall - Húsafelli', 64.6902, -20.9087, '{0}', null, null, null, null),
  ('Dimmikrokur', 63.5775, -19.8096, '{8,9}', 'Turn into the road with the sign Ásólfsskálakirkja.', null, null, null),
  ('Djupvegur - Hnifsdal', 66.1207, -23.1267, '{2,4,6}', null, null, null, null),
  ('Djupvegur 2', 66.1362, -23.1568, '{2}', null, null, null, null),
  ('Drangshlíðarfjall', 63.5274, -19.5614, '{7,8,9}', 'Picturesque surrounding with nice view over the ocean and glaciers in the back, steep cliffs with the highest pick Drangshlíðarfjall with appx. 500m height. Easy access by car from the main road, just about 3 km before main turn to Skógafoss driving from Reykjavik. Take off in green valley in Skarðshlid farm, pretty steep slope facing south. Even in calm wind you can easily take off and have a good thermic from the fields below.', null, null, null),
  ('Draugahlíðar', 64.0516, -21.497, '{14}', 'Fun little bowl pointing towards Sandskeið, capital and small Coffee Room. This is the slope south side of the road when driving east past the little cafeteria. Height difference is not gorgeous, but could just give the option XC on a sunny clear day.', null, null, null),
  ('Dynjandi', 65.7741, -23.1731, '{12}', 'Walk from the bridge crossing Svíná, in the middle of Dynjandisdalur, for about 15 min. to the lower shoulder. Sharp stones near the edge but look carefully and you will find a bed of moss. Closer to the waterfall you find more grassy/mossy areas but it also becomes lower. Spacious area below for landing.', null, null, null),
  ('Egilsstaðir, Fjarðarheiði', 65.2803, -14.2845, '{12}', 'At this site you will need to be flying when the wind blows from the West, if there are clear skies and the sun is out then take care because the sea breeze will blow in from the north.', null, null, null),
  ('Eilífsdalur Kjós', 64.258, -21.6506, '{0}', 'Matti says that it is only possible to fly in winds. Conditions can become strong bottom inside the valley is narrow and narrow. The wave of Honor Pass may intensify the situation further there.', null, null, null),
  ('Esja - Þverfell', 64.2156, -21.7385, '{8,9,10}', 'Walk to the left of the walkway Esja. Take off above the rocks. Landing on the parking lot of Mógilsá.', 'All vehicle access parking', 64.2082, -21.70555),
  ('Esjan 1', 64.2148, -21.7232, '{8,9,10}', null, 'All vehicle access parking', 64.2082, -21.70555),
  ('Esjan 3', 64.2658, -21.8199, '{10,11,12}', null, 'All vehicle access parking by main road', 64.2556, -21.82709),
  ('Esjan Kjos', 64.266, -21.5002, '{2}', 'Driving through the holiday home neighborhood towards Skálafell jeep land that ends up in the path Svínaskarð. Stopping the axis called Múli and he came up. Múli is sleek, rounded and generally well vegetated. Very easy to take off from anywhere and at any height, depending on wind velocity steps. You can achieve strong lift into the bottom of the mountains.', null, null, null),
  ('Eyjafell - Kjos', 64.2979, -21.5197, '{15}', 'The obvious rounded hill at the east end of the valley in which Kaffi Kjos and Medalfellsvatn lie. Park near the summerhouses at the bottom of the slope. Landing is next to the car and there are plenty of alternates. Recommend climbing all the way to the top so as to get a good feel for wind and also to get the best takeoff. There''s plenty of grass and moss up there.', null, null, null),
  ('Eyjafjöll - Seljalandsfoss', 63.5803, -19.8768, '{9}', 'Not a great TO but manageable.', null, null, null),
  ('Eyrarfjall - Efrihlíd', 64.3193, -21.7268, '{14,15}', 'The site it situated near the road around Hvalafjordur (47).', null, null, null),
  ('Falkafell', 65.6507, -18.141, '{3,4,5}', 'Fálkafell is a 1km. from Akureyri. It is very good to fly in east wind and land on the Golf course', null, null, null),
  ('Festarfjall', 63.8573, -22.3397, '{10}', 'Flyable in SW winds (possibly in South aswell, not tested)', 'All vehicle access for this great parking spot, only about 2 minute walk up to TO with a slight slope.', 63.8595, -22.33932),
  ('Fljótshlíð - Hella', 63.7266, -19.9437, '{8,9}', 'We took off to the church, but seems to be able to take off anywhere in the loop. This is a grassy slope.', null, null, null),
  ('Flókadalur', 64.5975, -21.4966, '{0,1,15}', null, null, null, null),
  ('Fnjoskardalur', 65.5482, -17.6348, '{10,11}', null, null, null, null),
  ('Geitahlíð við Krísuvík', 63.8672, -22.0139, '{9,12,13}', 'Nice flying site. It takes approx 20 min. walking up to the takeoff point. Possibly a good place to start a long flight on a good day to all Herdísarvíkina and then inland.', null, null, null),
  ('Gerðafjall', 64.8751, -18.0025, '{9}', 'you can park your car at the camping and then just walk up as high as you want to.', null, null, null),
  ('Grenivík', 65.9401, -18.1913, '{12,13,14}', null, null, null, null),
  ('Grimarsfell - Flatafell', 64.17, -21.5269, '{2}', 'This site is situated in a close a proximity to the route 36 from Reykjavik to Þingvellir (around 8km drive from Mosfellsbær). The slope is exposed N, NE. Starting place can be reached by taking the route marked Melkot or a little bit further east next turn to Helgafoss', null, null, null),
  ('Grímsmúli', 64.7087, -21.9548, '{12}', null, null, null, null),
  ('Hafnarfjall by Siglufjörður', 66.1514, -18.927, '{4,5}', null, null, null, null),
  ('Hafrafell 1', 64.1369, -21.653, '{12,13,14}', 'Local club site. Seabreeze and thermals in summer. Very popular site. Normal approach is to park here and walk up the path behind the summerhouse with the flagpole. It''s a 15 minute walk. DO NOT park right in front of the summerhouses: trees have been newly planted there. Instead, please use the parking space just nearest to the main road (marked with a wooden post). This site has a height limit of 3000 feet QNH / 914m, due to airspace above. It is also not possible to fly within 6NM (12km) of Reykjavík airfield, because of their CTZ. Please advise Reykjavík Tower before flight and when last glider lands. Phone: 4244142. They will include a notification in the ATIS. Be aware that beginners as well as experienced pilots will be using this site.', 'All vehicle access parking, about 20 minutes walk up to TO 1. With 4x4: 64.1357, -21.6474.', 64.1408, -21.66555),
  ('Hafrafell 3', 64.1399, -21.6541, '{12}', 'TO for beginners - Flyable in West winds. TO has grass, great place to start when the beginner just wants to fly traight out for a short amount of time. Local club site. Seabreeze and thermals in summer. Very popular site. Normal approach is to park here and walk up the path behind the summerhouse with the flagpole. It''s a 15 minute walk. DO NOT park right in front of the summerhouses: trees have been newly planted there. Instead, please use the parking space just nearest to the main road (marked with a wooden post). This site has a height limit of 3000 feet QNH / 914m, due to airspace above. It is also not possible to fly within 6NM (12km) of Reykjavík airfield, because of their CTZ. Please advise Reykjavík Tower before flight and when last glider lands. Phone: 4244142. They will include a notification in the ATIS. Be aware that beginners as well as experienced pilots will be using this site.', 'All vehicle access parking, about 10 minutes walk to TO 3. With 4x4: 64.1357, -21.6474.', 64.1408, -21.66555),
  ('Hafralækjarbunga', 65.8703, -17.4748, '{2,3}', null, null, null, null),
  ('Haukadalsalda', 63.9665, -19.9462, '{12,14}', 'Wind Bag at airport Höfðalæk gives an idea of the wind.', null, null, null),
  ('Helgafell, Mosfellsdalinn', 64.1752, -21.643, '{1,2}', 'Flyable in NE winds. The TO is ok with grass.', 'All vehicle access parking, takes about 15 minutes to walk to TO. Easy slopes.', 64.1736, -21.63423),
  ('Hengill', 64.0843, -21.3138, '{14}', 'First take off about 1 km from the road, plenty of small hills and ridges to cross in order to get to the main mountains. At the begining, might be turbulent due to hills in front of you. Be prepared for emergency landing on the way. Great flying close to the main peak, Hengill which is 805m.', null, null, null),
  ('Herdísarvík - Einarsreitur', 63.8795, -21.7247, '{7,8}', 'The hill where the road turns to the lake and parking on your right. Easy to walk up but the top is rather small. Rather steep front and no grassy slope if it fails to take off.', null, null, null),
  ('Herdísarvík - Langabrekka', 63.8898, -21.6539, '{7,8,9}', 'HDV = Herdisarvik, Flyable in South wind or S-A wind. It''s a long craggy ridge along the coastline, near Strandakirkja. In the right wind direction it should be easy to fly back and forwards along the crest of the ridge. This is a very beautiful area, where the Herdisavik lava flow and Krisuvik lava flow meet.', 'Easy access parking. About 25 minute walk to TO. Expect steep slope below TO.', 63.8772, -21.69456),
  ('Herdísarvík - Stebbastaður', 63.873, -21.8739, '{7}', 'Is HERDISARVIK lava somewhat west of the hill but Langabrekka, TO from soft moss grassy place and a short flying rocks east of.', null, null, null),
  ('Hjörleifshöfði', 63.4177, -18.7535, '{7,8,9,10}', 'This former island about 10 minutes'' drive east of Vík í Mýrdal on Route 1 is now surrounded by the black sands of Mýrdalssandur, which make for limitless landing options. A hiking path leads to the grassy takeoff area. Iceland''s second settler, Hjörleifur, is buried at the peak. The grass-covered ruins of an old farm lie on the hiking trail on the way to the takeoff spot.', null, null, null),
  ('Hlíðarendi', 63.9057, -21.4548, '{10}', 'Flyable in SE, S and ESE wind', 'Easy access parking for Hlidarendi. About 10 minutes easy walk up to TO. With 4x4: 63.9028, -21.46321 (4 minutes).', 63.899, -21.4566),
  ('Hlíðarfjall', 65.6711, -18.2476, '{4}', 'You can drive up to the ski resort and jeppafær asphalt road almost all the way to offer top. Often only gone north from the parking lot on the trail when the lower takeoff is used.', null, null, null),
  ('Husavik, View point', 66.0377, -17.3459, '{13}', 'Approx 1 km long border the road into town. You can stop and Parker car a little stint with views of the statue. Large landing area on the beach.', null, null, null),
  ('Husavikurfjall', 66.0473, -17.3007, '{10}', null, 'All vehicle access up to tourist view point, short walk to TO from there.', 66.0463, -17.30372),
  ('Hvalfell Botnsdal Hvalfirði', 64.3845, -21.2535, '{12}', null, null, null, null),
  ('Háabrún Tungudal Ísafirði', 66.0626, -23.2239, '{7,8}', null, null, 66.0637, -23.22407),
  ('Háfell', 63.4424, -18.8619, '{4,6}', 'Beautiful grassy takeoff that handles many wind directions, XCs possible along east-west running ridge to the south as well as north-south running ridge to the north. 4WD track to the top.', null, null, null),
  ('Háls á Kinn', 65.8434, -17.5586, '{4}', 'Walk away from the farm throat. The mountain called Cheek. On a good day it would probably be able to fly up in the highlands of this place.', null, null, null),
  ('Húnaver', 65.5221, -19.8059, '{0,4,8,12}', 'Walk up any mountain, depending on wind and glide down.', null, null, null),
  ('Ingidalur', 65.9326, -23.5732, '{9}', null, null, null, null),
  ('Ingidalur 2', 65.9188, -23.5272, '{10}', null, null, null, null),
  ('Ingolfsfjall', 63.9645, -21.0656, '{8,12}', 'Take off the edge of the walk of from Route 1 (the Kögunarhól). A short walk from the road similar to the mounting Hafrafellið. You can take the air in both directions. Also, you can walk all the way up the mountain a very steep hill!', null, 63.9588, -21.07203),
  ('Ingolfsfjall 1', 63.9615, -21.0736, '{8,12}', 'Flyable in South winds', null, 63.9588, -21.07203),
  ('Ingolfsfjall 2', 63.9758, -21.0006, '{4}', 'Flyable in East winds - NOT TESTED', null, null, null),
  ('Kambar', 64.0046, -21.2419, '{4}', 'Flyable in East winds', 'All vehicle access parking', 64.007, -21.24258),
  ('Landmannalaugar', 63.9958, -19.0632, '{7,8,9}', null, null, null, null),
  ('Laufás', 65.8865, -18.0643, '{12}', 'this take off, is on the way from Akureyri to Grenivik, when closing to Grenivik you will have a old church and farm on the left site of the road (there is a little museum), you can park car there. walking to take off is about 10-15min, usualy there are flags at the parking lot so you can straight away recognize if its flyable or not. optimal flying condition : W 5-7 m/s. before flying here, call the owner of the land for permission!!!', null, null, null),
  ('Laugar í Sælingsdal', 65.2418, -21.8156, '{4}', 'The mountain behind the camping grounds. Hike up about 20 min to reach a nice, grassy area for take-off. Fly in direction of the sea to reach a cliff belt higher than the take-off.', null, null, null),
  ('Laugarvatnsfjall', 64.2294, -20.7651, '{6,9}', 'From the old national park roads is more than a half-hour walk up the mountain Laugarvatn. In some situations you may have. not go all the way. There is a parking lot where the ski lifts were. Some parts are pretty rocky on the mountain. It pays to look for moss adult spot to take in air.', null, null, null),
  ('Lokufjall', 64.2948, -21.785, '{14}', null, null, null, null),
  ('Lundarbrekka', 65.596, -17.529, '{3,4}', null, null, null, null),
  ('Lundareykjadalur', 64.5584, -21.5417, '{1}', 'Long spine. Drive to the town of Gröf and walk straight up the mountain until an acceptable take-off feel.', null, null, null),
  ('Lágafell', 64.3509, -21.9442, '{14}', 'Go the route route from Thingvellir and turn into Eyfirðinga course and Lágafell right.', null, null, null),
  ('Lágafell', 64.3445, -20.9689, '{14,15}', null, null, null, null),
  ('Mattahorn by Vifilfell', 64.0429, -21.5358, '{0,1,2}', null, null, null, null),
  ('Midfell vid Thingvallavatn', 64.1802, -21.0467, '{5,13}', null, 'A short but brisk walk up to TO.', 64.1738, -21.04397),
  ('Miðdalsfjall', 64.2696, -20.6546, '{9,10}', 'Drive barn Vall road ca. half way to Gold Coffin. Net on takeoff.', 'All vehicle access parking. With 4x4: 64.2689, -20.63885. By the guesthouse/golf course: 64.2448, -20.66099.', 64.2504, -20.66786),
  ('Mosfell', 64.1943, -21.6341, '{12}', null, null, null, null),
  ('Mosfell - Grimsnes', 64.1412, -20.5997, '{4,13}', 'Flightlog says flyable in East, but we wonder if it isn''t possible to fly there when the wind is coming from West.', null, null, null),
  ('Nefið', 65.5839, -17.9997, '{0,1,15}', '45 minute walk up to TO, according to a fellow pilot there is not a lot of thermic but a great place to fly nonetheless.', null, null, null),
  ('Nesjavallavirkjun', 64.1135, -21.2794, '{4}', 'Flyable in East winds', null, 64.1134, -21.28532),
  ('Nesjavellir', 64.1242, -21.3132, '{12}', 'Flyable in west winds, the TO has gravel.', 'All vehicle access parking. You park at TO site so zero minute walk to TO.', 64.1238, -21.31185),
  ('Nesjavellir - Farmers', 64.1153, -21.2604, '{4,5}', 'The TO is right above the farmhouse', null, null, null),
  ('Njardvik / Borgarfirði Eystri', 65.5519, -13.9388, '{14,15}', null, null, null, null),
  ('Núpakambur', 63.4591, -18.8668, '{4,5}', 'Drive up road 215, the road goes near the TO, good place to fly in E and SE.', null, null, null),
  ('Oddskard', 65.0654, -13.9216, '{8,9}', 'Beautiful place to take flight. View is spectacular even though you only take a short flight.', 'Along the main road will be a gravel road, all vehicle access. From there about 1 minute to walk to TO.', 65.0651, -13.91951),
  ('Onundarfjordur', 66.0127, -23.3846, '{14}', null, null, null, null),
  ('Onundarfjordur 2', 65.981, -23.409, '{0}', null, null, null, null),
  ('Petursey a Solheimasandi', 63.4658, -19.2703, '{0,4,8,12}', null, 'All vehicle access parking, prepare for a short hike up 200 meters.', 63.4686, -19.25431),
  ('Reykjafell', 64.1574, -21.6244, '{12,13}', null, null, null, null),
  ('Reynisfjall East', 63.4143, -19.0231, '{4,5}', 'Vík í Mýrdal', null, null, null),
  ('Reynisfjall West', 63.4053, -19.0364, '{12}', null, null, null, null),
  ('Reyðarbarmur Lyngdalsh.', 64.2133, -20.9021, '{5,6}', null, null, null, null),
  ('Sandfell', 64.0356, -21.6114, '{1,2}', 'Flyable in NE, possibly in N-wind as well. There is a net on this TO and a pipe to place your windsock if you have one.', 'All vehicle access parking', 64.0352, -21.61131),
  ('Sauðárkrókur', 65.7638, -19.6619, '{3}', 'there is a ridge by the sea, by the road on the way from Sauðárkrókur in the west direction. flyable from 5m/s up to 8m/s. when its gusting up, over 8, watch out for the landing aproach, it might get tricky.', null, null, null),
  ('Seljalandsfoss', 63.6189, -19.9833, '{12}', null, null, null, null),
  ('Sieðisholar', 64.06, -20.8448, '{4}', null, null, null, null),
  ('Siglufjörður', 66.01, -18.7257, '{13,14}', null, null, null, null),
  ('Skalafell', 64.2401, -21.4459, '{4,5,6}', 'Flyable in Eastern winds and SE winds. Sometimes the staff road is open during the summer and at that time a 4x4 car can reach the TO. During winter this place is a ski resort so the TO should be accessible via ski lifts.', 'All vehicle access parking. The walk up takes about an hour.', 64.2321, -21.43012),
  ('Skarðsfjall', 64.0202, -20.1189, '{4,5,6}', 'Go to the mountain on a track opposite the town. Request for permission to pass through the gate.', null, null, null),
  ('Skarðsmýrarfjall', 64.0514, -21.3596, '{8,12}', null, null, null, null),
  ('Skeljavik', 66.1042, -23.1147, '{4}', null, null, null, null),
  ('Skutulsfjordur', 66.0512, -23.1768, '{2}', null, null, null, null),
  ('Skógafoss', 63.5316, -19.5096, '{8,9}', 'It is quite small place for flying, you can squeeze in 2 paragliders but flying on left and right site of a waterfall. You can always try to jump more to the right site, close to Skógar museum where you can find slope with some trees.', null, null, null),
  ('Snartastaðanúpur', 66.3549, -16.4707, '{2,8,12}', 'north of Kópasker', null, null, null),
  ('Stapafell', 64.7721, -23.6573, '{6,8,10}', 'Snæfellsnes. Gorgeous airside breeze that takes both the south and north. High mountain lies to the east of Stapafell. Many high and great mountains that give great possibilities.', null, null, null),
  ('Strutur', 64.7471, -20.6878, '{7,15}', null, null, null, null),
  ('Sudureyri', 66.1277, -23.556, '{12}', null, null, null, null),
  ('Svínahlíð við Þingvallavatn', 64.1844, -21.2351, '{4,5,6}', 'Flyable in east and S-east winds. TO is moss, rock, shrubbery and no net. But this place is very beautiful.', 'Very short off road leading up to a fence, space for maybe 4 cars. About 25 minutes walk up to TO.', 64.1961, -21.22696),
  ('Thingeyri', 65.8756, -23.5154, '{0}', null, null, null, null),
  ('Ulfarsfell', 64.1516, -21.7273, '{2,3,4,12,13,14}', 'Ulfarsfell is flyable in: West, N-W, NE and East winds, TO''s will vary for wind direction.', 'The general parking area for Ulfarsfell, about 15-20 minutes walk up to TO. With 4x4: 64.1477, -21.71418.', 64.1521, -21.73697),
  ('Ulfarsfell', 64.147, -21.7086, '{4,5}', 'Flyable in east winds.', 'Second parking place for Ulfarsfell. With 4x4: 64.1477, -21.71418.', 64.1376, -21.72143),
  ('Undirhlisar', 63.9927, -21.8955, '{14}', 'Easy to walk up to, take about 5 minutes. There is a net on the TO. Flyable in N-W wind', null, 63.9935, -21.89103),
  ('Vaðlaheiði', 65.7271, -18.0168, '{12,13}', null, null, null, null),
  ('Vaðlaheiði (neðri)', 65.7344, -17.9537, '{4}', 'TO is right by the main road.', null, null, null),
  ('Vifilsfell', 64.0496, -21.5566, '{4,14}', 'Flyable in N-W and East winds', 'There is parking near the mine. Also near the airstrip: 64.0547, -21.58015.', 64.0507, -21.53475),
  ('Vörðufell á Skeiðum', 64.0505, -20.5657, '{6,7,8,9,10}', null, 'All vehicle access parking, prepare for a short hike.', 64.0424, -20.54684),
  ('Vörðufell á Skeiðum Norð', 64.0898, -20.5239, '{3,4}', 'This place is ideal for flying in Vörðufelli falls in an easterly direction. Above some bungalows which stand at slope is a large grass suitable for takeoff. If you drive as high up between the dwelling and the possible, is a short and easy path from the top dwellings to the takeoff. If the wind is small would also be able to walk right up on the mountains.', null, null, null),
  ('Æsustaðafell', 64.1694, -21.6191, '{0,1,2}', null, null, null, null),
  ('Þakgil', 63.5311, -18.8945, '{6,7}', 'Take the road up from the next valley, landing is in the camping area below. A short sled ride (1 min 30 sec) but may be thermallable in better conditions!', null, null, null),
  ('Þorbjörn - Grindavik', 63.8671, -22.4334, '{0,4,8,12}', 'There''s a road to the top of the mountain (left turn just before the hill while driving from Grindavik)', null, null, null)
) as neu(name, lat, lng, richtungen, beschreibung_en, parkplatz, park_lat, park_lng)
where not exists (select 1 from public.island_startplaetze);

commit;

-- Kontrolle: sollte beim ersten Mal 119 zeigen
select count(*) as startplaetze, count(*) filter (where aktiv) as eingeschaltet from public.island_startplaetze;
