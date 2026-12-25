-- Sample shop. Change the names, prices and reward before opening to customers.
insert into app.shops(id,name,tag,cats,goal,gift,daily_limit) values
 ('davara','Davara Coffee House','Filter coffee and hot tiffin, made fresh all day.','{Coffee,"Tea and milk",Tiffin,Snacks}',9,'Filter coffee',2);
insert into app.items(shop_id,name,price,cat,veg,descr) values
 ('davara','Filter coffee',40,0,true,'Strong decoction, frothed milk. Contains milk.'),
 ('davara','Sukku coffee',45,0,true,'Dry ginger, coriander seed, palm jaggery.'),
 ('davara','Cold coffee',90,0,true,'Blended with ice cream. Contains milk.'),
 ('davara','Masala tea',30,1,true,'Ginger and cardamom. Contains milk.'),
 ('davara','Badam milk',70,1,true,'Served hot or cold. Contains milk and nuts.'),
 ('davara','Rose milk',60,1,true,'Chilled. Contains milk.'),
 ('davara','Ghee podi idli',80,2,true,'Mini idlis tossed in podi. Medium spicy.'),
 ('davara','Masala dosa',95,2,true,'Potato filling, sambar, two chutneys.'),
 ('davara','Egg dosa',100,2,false,'Pepper and onion. Contains egg.'),
 ('davara','Medu vada',50,3,true,'Two pieces with sambar.'),
 ('davara','Onion pakoda',60,3,true,'Crisp and spicy.'),
 ('davara','Chicken puff',45,3,false,'Spicy. Contains wheat.');
