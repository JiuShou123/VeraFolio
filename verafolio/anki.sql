CREATE TABLE col (id INTEGER PRIMARY KEY, crt INTEGER NOT NULL, mod INTEGER NOT NULL,
  scm INTEGER NOT NULL, ver INTEGER NOT NULL, dty INTEGER NOT NULL, usn INTEGER NOT NULL,
  ls INTEGER NOT NULL, conf TEXT NOT NULL, models TEXT NOT NULL, decks TEXT NOT NULL,
  dconf TEXT NOT NULL, tags TEXT NOT NULL);
CREATE TABLE notes (id INTEGER PRIMARY KEY, guid TEXT NOT NULL, mid INTEGER NOT NULL,
  mod INTEGER NOT NULL, usn INTEGER NOT NULL, tags TEXT NOT NULL, flds TEXT NOT NULL,
  sfld INTEGER NOT NULL, csum INTEGER NOT NULL, flags INTEGER NOT NULL, data TEXT NOT NULL);
CREATE TABLE cards (id INTEGER PRIMARY KEY, nid INTEGER NOT NULL, did INTEGER NOT NULL,
  ord INTEGER NOT NULL, mod INTEGER NOT NULL, usn INTEGER NOT NULL, type INTEGER NOT NULL,
  queue INTEGER NOT NULL, due INTEGER NOT NULL, ivl INTEGER NOT NULL, factor INTEGER NOT NULL,
  reps INTEGER NOT NULL, lapses INTEGER NOT NULL, left INTEGER NOT NULL, odue INTEGER NOT NULL,
  odid INTEGER NOT NULL, flags INTEGER NOT NULL, data TEXT NOT NULL);
CREATE TABLE revlog (id INTEGER PRIMARY KEY, cid INTEGER NOT NULL, usn INTEGER NOT NULL,
  ease INTEGER NOT NULL, ivl INTEGER NOT NULL, lastIvl INTEGER NOT NULL,
  factor INTEGER NOT NULL, time INTEGER NOT NULL, type INTEGER NOT NULL);
CREATE TABLE graves (usn INTEGER NOT NULL, oid INTEGER NOT NULL, type INTEGER NOT NULL);
CREATE INDEX ix_notes_usn ON notes(usn);
CREATE INDEX ix_cards_usn ON cards(usn);
CREATE INDEX ix_revlog_usn ON revlog(usn);
CREATE INDEX ix_cards_nid ON cards(nid);
CREATE INDEX ix_cards_sched ON cards(did,queue,due);
CREATE INDEX ix_revlog_cid ON revlog(cid);
CREATE INDEX ix_notes_csum ON notes(csum);
INSERT INTO col VALUES (1,unixepoch(),unixepoch()*1000,unixepoch()*1000,11,0,-1,0,
  '{"schedVer":2,"curDeck":1,"activeDecks":[1]}','{}','{}','{}','{}');
UPDATE col SET models=(
  WITH kinds(mid,kind,name,front,back) AS (VALUES
    (1799086501,0,'VeraFolio Q&A','{{Front}}','{{FrontSide}}<hr id="answer">{{Back}}'),
    (1799086502,1,'VeraFolio Cloze','{{cloze:Front}}','{{cloze:Front}}<br>{{Back}}'))
  SELECT json_group_object(mid,json_object(
    'id',mid,'name',name,'type',kind,'mod',unixepoch(),'usn',-1,'sortf',0,'did',1,
    'css','.card {font: 20px sans-serif; line-height: 1.6; text-align: left} .cloze {color: #2563eb} img {max-width:100%}',
    'latexPre','','latexPost','','tags',json('[]'),'vers',json('[]'),'req',json('[[0,"all",[0]]]'),
    'flds',json('[{"name":"Front","ord":0,"sticky":false,"rtl":false,"font":"Arial","size":20,"media":[]},
                  {"name":"Back","ord":1,"sticky":false,"rtl":false,"font":"Arial","size":20,"media":[]}]'),
    'tmpls',json_array(json_object('name',name,'ord',0,'qfmt',front,'afmt',back,'bqfmt','','bafmt','','did',null))
  )) FROM kinds
), decks='{"1":{"id":1,"name":"Default","dyn":0,"conf":1,"mod":0,"usn":-1,"desc":"","collapsed":false,"browserCollapsed":false,
  "extendNew":0,"extendRev":0,"newToday":[0,0],"revToday":[0,0],"lrnToday":[0,0],"timeToday":[0,0]}}',
  dconf='{"1":{"id":1,"name":"Default","mod":0,"usn":-1,"dyn":false,"maxTaken":60,"timer":0,"autoplay":true,"replayq":true,
  "new":{"bury":false,"delays":[1,10],"initialFactor":2500,"ints":[1,4,7],"order":1,"perDay":20},
  "rev":{"bury":false,"ease4":1.3,"ivlFct":1,"maxIvl":36500,"perDay":200,"hardFactor":1.2},
  "lapse":{"delays":[10],"leechAction":0,"leechFails":8,"minInt":1,"mult":0}}}';
CREATE TEMP TABLE deck(id INTEGER, name TEXT);
CREATE TEMP TRIGGER add_deck AFTER INSERT ON deck BEGIN
  UPDATE col SET decks=json_set(decks,'$.'||new.id,json_set(json_extract(decks,'$.1'),
    '$.id',new.id,'$.name',new.name,'$.mod',unixepoch()));
END;
CREATE TEMP TRIGGER add_card AFTER INSERT ON notes BEGIN
  INSERT INTO cards VALUES(new.id+1,new.id,(SELECT id FROM deck),0,new.mod,-1,0,0,
    (SELECT count(*) FROM cards)+1,0,0,0,0,0,0,0,0,'');
END;
