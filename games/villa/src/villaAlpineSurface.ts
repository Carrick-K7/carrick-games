import * as THREE from 'three';

// Original, seamless 128² lithography: fractured bedding, short mineral lips, and pockets of
// fines. The packed four-bit neutral pigment is sampled in different physical charts on scree,
// pasture and the lake; it is not a picture of scenery. Decode the plate once, not the landscape
// on every frame. Literal swatch levels are linear reflectances; mipmaps average fine grain away.
const plate =
  'uqu8vdy6iJqZiIaIiIibqYd4mqqZiImqmpeHd3dmVmZ67u7cuphkZnd3d4dFVEIjRniYZnaJzMzczLurmau7u87ezMu6und4iHiHd4eImrh3aJqpiZl3ZXdnVmZ2Z2iZ' +
  'q7zu3Mupdkd4d3d2UxACRXiIiYmIqr3dzMyqu7qqqJv+3LurqqqXd3eIh4iIiKupd2iaqph2VmeJmYmJqqqqqImr3ey8qHdYiHiGVDNEZ4d1aKqZiqu9zdzLu7q6qIi+' +
  '/tvLy5q8qIh3eYmYmamaqYd3mamHVoiYmZiJiJqZiYeJrM3dzKmIZ3eGZSRXeIeHdnmpqYqrvN3M3bvLyWaM7v3MvLq7zLqYiJmamZqqmImIeImXZ5u5h3iIhnd4h3d1' +
  'irzd7su6qIl3VTVniJh4d3Z5qaqaq8zN3MzLy5d5vN7+zMu6rN3LqYiamau7qIiYiImXd4vLqZiIh4dmd3dnRYm73e26urqYdTNXmZh5iIh3epmru7vM3czd3amqu7vO' +
  '/tzMurzMy6mIiaqry5iHeIiZdnm7urqZiHeHZ3iHZ1Z5q97eypqql2I2iJmYeJiYdoqZq7u7zMzd3Mua3szM3t3cvLqszcuqmJmbu7qYmIiZd3mpq7qqmIiHeIeIeHZX' +
  'iKvd7bqqqqVFaIiJl3h3d3aImaqqu83dzdqave3Nzd7tzMzLrLy7mYipqqu8qJmYh5m7mqq6mZh4h4iJmYiGeZic3cy6mql0eZeHeYdlVXdnd3d4maq6qrqHi97czd3e' +
  '3cu7u6qrupmKq7u7u7mZh4rcqpmaqZqZiZmZmZiZl4mZq9zMuZqYh7qpd3eHVXiIh3ZWd4mau7yomcur3d3+7d27qZqpq6mpmau8vMuZiJvtyrqpmqmpqqqZmqqZmqiq' +
  'qszMzLmYeLu5mYd3dUd5h3d3VnmczLuYec26mMzu7u7su6mJmKmZmarNy7qqmszczLzLqpuqmru7q6q7uqupq8y7zMqnd4zrq6mIeHRGiYd3ZjeIq8y4h4zLmamc7//+' +
  '7cqomaqampmImZu83ty8y8y8y6q7uqqqq7q7u6qrqazLy8y5dXq8y6qqqZiGV4iHZ3dHeJvMmJrMuqqqjO7///27qrurqbqWV73t3Lu7q8yrrLqruqqaq7q7vLq7u5ma' +
  'q7zKhniaq8yqu7qZl1eIh3iGV4iLqqvcu7uqupzf///9y7rMzLqpiqu7u7u7q7u6qZqqqru5mamru7zLu6uomaqod3ipiZvcubvLqpl3mYiId1Z4iJrNuqu8qpuq7///' +
  '/ty73u3KvduZqqqrq6qqqoiamqq7qqq6qry7vLq7mXd2Zomph4iavLmau7uahpqZmodVZVacyruru7uquq7//t3cvf/tzf3KirqqqruqqpiHiKqququauqq7y7uqmphV' +
  'VniHdmiImbq7qoiZqYd4mqqWRENpqau7u8u7uqu63/67u97+//7tyom6qpq6q6qYd3iaq7uqqqqrq7upiHdnZ6y5mZh1Z4mqy7u6mpmIiZqJZTBHmIm7uru7u6ury8zc' +
  '3e3d3//+7tmJq6qrvLuqmIiHmpqquru6mJiIiIiImrq7uZmJd0aKrMzLy8u6mJqqqoU0Z4iaqqqry6q7u7ze7v7szP///v7bmruqq7vLu5mYiJqqmZmYiZmqvMy7upma' +
  'u7mYmHdmibzczMy7q5iZqrdVZ2VmaKqqqrq6u8zM7//+3N////7/25vMurzM3MqpmpmqqId3irzN3NzKqqmYmaq5qZqpZoms3My7q7uoqahkaIdleIeKqZuqu83cze//' +
  'y9/////97+y83Lq8zdzMuqqpqXZ4itzLqru8y6qoiZqqururunV5vMzMzKqqp6l2Z4h4RXiXeaqZq7zczu/+/d7//////e/+vd3MvN7e7cmIiamaq7u7qqury7u7qZiI' +
  'qqqrzLqWeay93LupqqeWeIl3d1Z4iGiZqarM3d7v3cv///////3/787t3MzdzLuZqr3dzKqqqqqru7u7u6qYeZq73cy7mHirvN3KqpmliamId3hXd4doqZqrvN3t3Mze' +
  '3u/////8///u3c3cy73M3f7+zbq6qqurvMuqnMvLuYiavN3svKmImqzMzKmZqMuXd4iZZ4eGV5qbu7vdy7ze/s3d7///7e//793Lu7zv//7tzM3bq7ury7vKmqzLu7qY' +
  'm83f3cu5qrzLvcuqrdu5h2iJmWZ5h3iaq7y5mqrM3e3v7d3u/+7v/+7tu83///3d3c3Nzcu7u83LuKrLuru7qJvO/u3dy8zMyqvd3+23uZh4iap3iHd4mqqpZovd3O7+' +
  '7v/czu7+/t3u7b3v/93N3N7t3t3bvMzcuru6q6uru6qazf7t3dvLzczP//3bl5mZiIm7h4iXiJh1aJvt3Mzt7u7u27zO/////+7/7e7c3dzu3d7dy6qbu83Lqpqqmrur' +
  'm87u3s3d3f/+zO7dy5iZiJiKy6iImKmHmszMvNy8zd7u7e27vO///////97d3t3e3t3c7sq83u7cvLqYmaqrvLrM3t7v//7t3b3u3bp4moeJnM26l4iHnN7cy7zMzM3d' +
  '/u3szLz///////7u7d7+7u7tze7azM3t27y6iZmaqqurvO///t3M3u2+/eypeamXibvdyadWnOzNzMzLu8zN7+/u7ty87/////////7v/v/+7d3t293N7tzLqpmZmZib' +
  '3v/u/+3d7t7s3+7LqWiamZq83Mp2e83dzMzMy73d7u///v7d3O7v////////////7t3c3evu3e3Mu7qplmab7/7d3u/+7u7u297uyqdpmpqrvMuHiry8zczMu7zN7e/v' +
  '////7Mve7//////////////t3e3s397uzLu6hniLvMze3u7v7u7u/tze7sqXaau7rNyXi7isvM3My8zM3u///////tvM3///////////////7dzd7b3u3dvKhoq8urzN' +
  '7u7//u7u/+7N7u66hnq7zMyorNy5vMzd3Ly8zN7//////9vMzv///////////////+3M3dzL7tzLmHnNy6rO3v7O//7u7v7cze7cypWau8uorN3NuszNzMu8zMzO////' +
  '/9y73//////////////////u3tzd7L3MuZm828u8zv/t3v/+/+7+687u3LmXisqqrNy7zJrMzLzMy8zLzv///+y6vf///////////////////93d7t3LmYvO3Mu6q97u' +
  '/d7//u3v/+zf7u3Ll4mZrMu6upmbvLzLu6q7u8zd7/+qrf/////+7f7v//////////7u3f/dy5iM7d3Mu73O7v3O///+/+/s7d3d3Kdpvcy5mIiImrurqpmZrMu8zO3L' +
  'vP/u/////93d3+//////////7+/u3Lq83LzMzMq73d3uz////u//3e7d28q7u7qphmd3iJu8q7qZmay7zLvKqtzc7f/////t3c3v///////////v/sq77+yc3Ny6vNze' +
  '7d/////v/s3sy7zv/typh2eHiZmauqqqqZmrqqqZqr27zO/////+3LzM3//////////+/ty7z/3Mu87cy7y8ze/u////7u293N7//93c3Ll4h4mZmqq7qZiYmZmKmt3c' +
  'q8zv/////u3MzO/////////v7dy83+7dzLvd3dzM3M3t3v///d7t3//+7e7t3My5h4iJqamqmaqHdmeavd3LuqrM7v////7t3d7///////7t3dzN3u/d7MyqzczMzM3c' +
  'zu3u7e3v///u7d7dzMzcuXiYmpmZiZmGZnirzt7cuqmbzd7+///+/t7v///////+3LzL3v3d3t3MuczM3e7dzd3s7u////3O7e3d3N283LmZmamamIh1RmirzNzMy6qp' +
  'mrze///v/u3e7////////Mq8zu3MvNze3curu97//d3N3N///szc3u7u7czbzNy6qpq7q5lkJFi7y7u8y7uqupm8zd/u/+/v7v7//////+y7vLqZm7zMzd7sqavv///d' +
  '3//e7t3d287v7t3Mu8zMy7q6u7uWVEaKq7qpu8u6u6qamry9zM3u7u3v////7+/svKh4iImrzN3u3biK3//9zf//q83N3LvO7+7c3LzN3Ly7q7vJdVZ3iamquau7uqqp' +
  'mpqbzLq8zO3N7u///97e7bmIiZqZm8zM3u3Lia3/7e//7Lmr3Ny63v3e3dy7zMy7urupdVeId3iZmqmru6qZqpqqu8zLy7zMzM3v7tzN7+uIiJqqmZrMzM3cy83b3e//' +
  '7dy7qau6m93t3d7LzMy7u7u7hkaIh3iIiImZmaqqqZmqu7zu3MurvLu83dy73v7Lmqqqq5mLzd3d7d3e3c//687cy7qqq7zN3N3dy7u7urq6qFZomYiYmJiImJmqqpmp' +
  'u7zN7u3LmZqqqrq73e7MqqqqqqqZm97t7e3e7t/v/9vezLzMyrzMzNzczMvLuqqrqWd3d3eImYmYiJmqq6qZmavLze3tuYmYiIiJvdu7u7qqqqqpqZve7t3t/t3v///M' +
  'zdy7zMzMzMzLy7rMy6qqmYd6mHhmZ5mZmYmYqrqqmqqqu93e7LhnVURWicqpq7u5mpqruqmb3u7u7u7d//7/3czNy8zLzMzNy8u7u7u6mHd4rKd4hmWImZmYiZqqqZmq' +
  'y8vMy6l2RDQ0Z5upmqmqmamaq6qarN3e3t3c7//u/+3czd3czMvLzMusu6q7qJmavLq5iId1aJqqmJiruqqYmsy7qph2ZmZmiaq6qqqqqpqqqpqqmqvN3d3Lvv/9zf/+' +
  '7e3u3uy8vMy6q7qoh3is3tuquZmZh3iamZmZq6qqmJuZl3d4mZiaqrmqqqq5qJmqq6mqmZmbu9zKmb7sy87////v/+/cy6u7q6qYdmi87tzLu6iqqpmXiJqpq6qYiImq' +
  'h4mrq6uqmauru7qqmZiKuqqpmIh4ibu6iJ3+zd3u////////3cqZqqmXVler3e3ty8uau8q6qYh3iaqJeImJmLzdvLvKqoq8u7yqqpmJmZq6qYh3iZu6mZvu3e3e3/7/' +
  '/////83suqqHVWeaqszd3dyqq8zLu7uqh4ibuqq6iInd3du8u6qJq7u8y6qZmIiaqpiHdnmamb3u3d3+7d/+//////7N7dumRVipqYqszcy6qs3czLu7qpmZu7q6mIq+' +
  'rMzLu8upibu8u7qpqaqJiamHdmd3iaz9zd3O7u3e7u//////zuzLlVeamZmYiaqrvLzdzNu7uqqrmrvLqYnMzKu7q7uqqXmqq6u6qpqZqYmZh3dlZ5vdvMzNzMzc3u7d' +
  '/////t7suamYmbqYiImqu8y93d3My6qry7qqmYm+y7qquqq6mqiJqampqpmpmpmIiXdlVWnMq7u83d283e7u3f////7O3Lvduaq6qIiKqru7vN7dzMqpq926mWed3cy6' +
  'mZmqqZqpeJqZqamqmZmIh4d2VFe8qampvM3Mu73N3czv/+/9zLzv3Km7y6mJiZmruazd3dzLqbvdy3VqzMu7qZmaqamqqHeaqpupiHh4h3ZnZVeqmYiJmZu9zLu7zN3d' +
  '3v/uy73v/syqvcupmYeImZmZzd3Mupm97Lhmiby8q6mZmZqZuZl3eJipl2doqqqHRFesqImJm8uqu8y7u8ve3Lq93Kq//u3LrM3Mqpmph5mYmavczLqarLhWeIiry6up' +
  'qImZiqqYh4iIiIiImbu7lkSLqqqpmpvMu6qquqrMy7zd3u3O/+3dyqvcy6qqqpmruqmLy7u6qal5m3eImruqqpmYmIqpmId3eJqpqqu7qYiKmZqqqau8zbu6mZmJqbze' +
  '3c3f/u3dzKmbq5mqqqqpq7u6iqq6uph2i7qFiaq7qqqpiImJqZh3d4mrurvLy6vNl5qbuqmrzMy6rKqpiZvd3bzv/+3d3LqqmqiJmZqpmZurqomaiZeImamYl3m7vKu7' +
  'qoeHiYiHiImZq7urq838qYiaqqqau8vbu6u6u5q83Lzv//7d3du6mZmJiIiZqqiqqpl3dVZ5rKmIh5hpqrqrqqmHiId3iYmZmrq6u9/+u6qJqru6mrzLy6u6uqupmr3v' +
  '///u3d3LqZqqiYmYiJiZqqqHI1V6y6lqmIiIaqu6qquqmIh3eImIiZmbve7by8uqibvMypvLvLu7q7uql5vf/+7u7czMyqmquZiImYh3mZhlVjeJmrqpeqqIiXqZqZqr' +
  'uYd2ZneJqZq87+3LzLzMuovd3cqbzLy6u7upiKve3dzd7t3Lq7mYmpqYiZiYiIZUZ4p5mpmqqZu7mYh4mZqqqpZVVWeb3//ty7y8zMvMzMuszu3bvdzcqqqambzd3LzM' +
  '3NzLuqqYiIiamqqaiGZEV5qpiqqqqrnMzKiJaYiImqpVeIm87t3czMrLvMy7zM3bvO7t283cy5iJnM/t3Lu7y7y8u6qYh4eJmqqamXZTV5qqqau7yrrK3dyoiVh4iaqo' +
  'aKy5m8ze3dyrqrvLy8zO7Lzt3bzN27iJrO7cy7zLq6q7u7qph3doeYmpmoZTVpqaqrq8y7vLq93bqohYZ4moh7qZmaq9zNy6maq8zMzN3u27zcu8u6u8zMu7zMzLurqZ' +
  'vMy6h2d4d4mJqqhkVnmYmau6vLvLu53d3JiHZ3dneKqImpmau7urqZqqy7zNzd3ty93byqvO7Lq6vMzMyrupqqmqmHd5mIiIiZh2VXiXeJmrqZy8u8nM3Muqh2dUR6y5' +
  'iZmauqqqq7qqq8vMzNzM3M28u7zv3MzLu7q7y7qZmZiJq6qqqpiYiZhlZ4qoiHh3iJiIrLurzMzLqqZUJIm6qYmqqqq7qr3cyrzM3c3Ny6qbq83ty8vMzMu7q6upqJl4' +
  'q83LuqqZiId1Vpq5iIh1VGeJmZqqu9y7vLpjRFeKqoeJqsy7vLu9zcrLzM3cu5mavu7cvM3Mze3cu6q6upiHebvMzKqqiYdVVXq7uYeHVmVWipq8zMy6u7qWVXh3mZiI' +
  'isu8zNzMzN7bzNzMuYmbvdy7u8zMzN3u7Myru7qZiHq7vMy7mHdkRXirqqmHZ0RmZpq83c3bqZmoiIh3d4iYiJqszMzMzMzN283KuqrMupvM3MzL3Mzd3tzLqrqaqIdp' +
  'u8zMq4ZURniYiaqpd2dEZmaay83dzJd2iqqHdneIh3iaq7zMq8zMzNm7q83cqqmru8y7q7y8zN3Lu6qrqZmHebu7u5dkVoiHiYmqqXZnRXdmis3N3ct2esuZh3Znd3Zn' +
  'iZqrq7q8u7uWqs7su7urvKvLy6qqu7vMqqqqqaqpdXmbuYdlaJmIeIqZmZh2ZlaIh4q83tu7mbu6mYdlZWVVZ3iJqquqvLqol87cvLqrq6urzLqZmpqru5qrmamqmGV4' +
  'mYZFeJmYdneJmomHZlZ1mHirzczd79mamYh1VVZVREdneJqrurmXibrMu6uqq7q7u8u6mamZmamamampqZhld2VFaKmYeJdlZ4qZh2Z2eImKuqut//65iXdmZmVlZkNF' +
  'Z3iJmrqGebynqru6qru7y7urqqipmIiImpqqqqmXU0RFd4mYeJmphmVoiZhmZoiamqmKz//cyqh2VVRVZWZDRWZmeZmYeau5eJqrurqqq8uqu6qZmZiImJu6mZqHYxJF' +
  'eIiIh3iamoiHd3d1VmeJu7uHjP/e3dzKmGVEVVVURDVmZnd3iqurqHmZmrqqmJu8u7u6mJmqmZqamXdmVUNGiJiYmYZ5moh3eId3VVVmiqumSL3O7dzdzLqYZmZlQ0VV' +
  'ZWVFZ6u6mYeqmamquqmau8zLuZmaqpmYeGZ3d3h2h3iJiJh1eZmIdmd4h3VEV4qqZWqb3e3N3t27qYh2ZURGVlRTNoqampmru6maqaqZm6zMzcuZqqmHaIiqqsundmiJ' +
  'mpmZdXiId3ZneHdmVVirlmeIi83e3f7ty7mZl4hlVWZDJGipmsy7vN25qZmqmaq8zM27qYd3mavN3d2qh2Z4mrmrqXV3d3dWZ2d2VVZYiWqod5rM3v7/7Mu6q6mYhmZl' +
  'I0eJmZy8u83dypmZqaqazM3duHZnm83N3czcuodVaZqrq6llZ4dnZWZWV3ZWZme7qHeJy87v/927uqupqYh2QjWIiHmru7u93cu5qpm7urzLuYZ3m8zLy93Lu7qpdmia' +
  'q7qpdmZ2dmZURniHdlN6u5dnirzO3/7supqbqrmYZBFniIeIqqq6u8zMupqZu6q7qYeJu6qru8zdzLu6uoZpu7vLuYZmZmZkRneZiXQ1iqqpiJq8zu3u3KmpmrvKZURE' +
  'ZneId5mpqbvNzLq7qru6mHebvLuqqqu8vLq8uqp2ebvMzLqXZWZVVneIiXZFeJiZiYmau83d7su5iJmZh1RXd3ZmZ3eIiomavN3by6u6qXir3MuqurvLzMu7q8yphmmb' +
  'zcu6mYh3Z3eHiGVEWJiHd4mJmqq83e7LqoiHdmd3mYd2Vnd4iYmZm6ze7MuqqZea3cy7urqry8u8vLzLqYd4m827u6q6mZmId2UyVpqYd3VoiZqrzd7uy6hmVGeaq6h3' +
  'dlZ5iZmJmIq83cuZmYd2i6u7u7uqvLzMzMy7u6mXeJu8y7u6qqqYZVQ0VoiZiGiHdmiJm83N7Kh1ZniKu6uZiIdXiJiImZibzNy6y7u6vLqampiJmauqq7zLy8u5iHia' +
  'qqu6q6mHZURVd5mYiJlpmYh2eJu7zKqJmZqaqaq6qpiIZ3iZiJqZm83Lvd3MvO26qrurmaqZmKq8y8zLqZmampqaqqh2V4eIiamZiImZaImZeIiKuZq73LuqmYmaqqmp' +
  'qoeIh5ibqpvMzMzN3O/aqqu8u7qpmJmIq7vMzLqaqZqYh4mImJq7qpqpqZmKqWeJmompiIic3MqqqZmYqYmZmaqIh4eJqqq7vNzMzd/9uqmpuqqpqZiZh4vLvMy6u6mY' +
  'dnibu7y7upqZqYmJmqlWiJmammWLyqu7qZmZmpmImJmZiJl4d6u7vMzMqs7/3LuqqpqaqpmYiIiaq8zNu7qYZnir3LqpmruqqaqXd4mIZmiJmYd4uqqqurqpqZqYiIma' +
  'd4mYd3ibq7vMy7v/7dy7qqqqqrqamZiIiaqrzMqpeIq8q7uamqvLuquph5mYh3VVeah4uZmZmry6u7qpiHd5mXepqYd4iau6mrzu/rzMu7qamqq7qZqpqpiaq7q6iJzM' +
  'qqqquqqbu6mqmImqmZd1VFeFi6iYiJqrvKu6mHd3d3aJmpiHh5qod5vf/L3MzMu6maqqqqqpqruYmZq5qb7tuquqqqqqqqupmZiJmamph1RWR6qoiZmauqurqZh2VGh4' +
  'iZiIiHiIZXms3Lq927qqqpqpmqqrqqqqqpiZms7/y6mauqu7u6qZmJhniImpqYhmQUmZmHmZqqqqmYdlV2aIiIiImZdVV3mrqpm6rMy6qpqaqpmqq6qqq7mXiL7v7cuY' +
  'iZq6vLu6iHiHVoiIibqJhjR2iJiJmrqpmHZWZ3d3mImJmYZlVpqrqqqJqZvLu6mqqqmZqqqqqauamr3czd3bqYmbq7vLuYiIdkd3iJmqmWWJVnmYh3iZh2Z4iId3d4iY' +
  'mHZVeJmpmZmZiZmby7uqqrqpqaqrqqqqvN2qq83N26iJiqvMyqmod3ZYiIibqZdot2V5iIiJmqmpmJiYeGeImGVYm7mpmZqZmZiYisy7u6qqqpmauombzv3aqavM3cu5' +
  'mIq7vLmZmHZ0d4iImqd4m5hnd4ibq6q6mZmJh3d3eXdoqqqqmaqquqqZqYvLvMu7uqqqq5mq3u7cuqurvMu7qZmaqru6mZh2VYh3eJl1nLqId3hnmru6uqmamJiHdlZV' +
  'mqqpqqmaurqpmZiKzLu93cqZqrqr3/7czcu7u7y6upmaqpmZmomZdUZnZ3ZlZ8u6mHZmd6u8y7uqmpiHZlRGepmqm6qaqqu6uZmaiLzbzd25mZqr3/7t3d3bu8yrqZqY' +
  'mpiZiImIiGNXdlQzaKiruqh2ZliKrMyqqZiIZUV5qqm6qquqmaq7upmZmZmbu7zMqYmaz/3c3e7tzMzLq5iXh3iHd3ZmZmVVdTM0Z4havMuoZndniry7y6mHVWeKmpmZ' +
  'mqmqqYqavMuZiJmaqomaqpZ3rf3MzM3uy7zLqrqHZmh4d3eHd2ZlZTM1eIh1eczLqHeIiKq7zMyoZmepmHZ4eIiJqpqqurzKmZmYmruqq7t3eMury8zN26ururuqh2eJ' +
  'mZmZmZiIZDNnd2h3ZZvNy6h5mZqavMzLmIq5homqqqm5mZqaqrusy6mZmZrMu7y6ma25mJmqq6mpqqq6qYZoiam6urqphkRoh4dneGerzdy4iqqqzLzLy7zah4uaqqu7' +
  'u7mZmrq7zMu6qZq6q7u6qazbuqqpqpmIiYiKmoh2VomrvMy7qGV5d3iXd3dZzN3byKqqu8zdu83tqImrqqq7y7zLqaury93Ny6qqu7u6qqzcrLurqqupl2dmeJiXZlaJ' +
  'q7zMypiKh2aHeHeFerzd3Li7u8zM3Lzv26q8zMy7vLu8zLq6q8zMzMu7uru7qZrOy6uru6mZmYdWZXd4ZmVWaKvc3MqryXdnh3iIZYrNzN3Iu7zc3LzP/LurzMzbzKy7' +
  'vMvLqpvNzLvbu7q7qYm966qqqrqYmYmIZVZ3dlZFVXeJzd273ahnd3h3iGWavMzcybvMvLqs/9u6rMzMu7y7u8zcqqqau8zLyqqZmHiL3MuqmpqpqZqKl2ZldmZWZmZm' +
  'aIqrrduodneHh4hmmbq7u6i7uqqa3+zKqqzLvMy6zMvMy6upl4mYiId3dmd4uqqqqaqqqaiJmZhmZWVniZiHd2eL3euZl2ZneXiIVYmZiZmZq6iJrdvMu7y8u7vKqszM' +
  'zLqpiGVUVmdmd4eZqZiruoiImaqZiJmZh3d4ipuomIdnrP/ruoZXZneHh2V3h3eJd4iInLuqur3NzLu7q6vM3LuoeZiZdmiZmaqZmoeHm6mXiZq6iZmJqqmqmZqqmYh2' +
  'SK//7LupVWd3d3d2Z3dmZlRYi7qYh6vczcy7uqqru80=';
const values = [105,117,128,138,148,158,168,179,189,199,209,220,230,240,249,255];
export function villaAlpineSurface(name: string, roughness: number) {
  const raw = atob(plate), data = new Uint8Array(128*128*4);
  for (let i=0;i<128*128;i++) {
    const b=raw.charCodeAt(i>>1), l=values[i&1 ? b&15 : b>>4], q=i*4;
    data[q]=data[q+1]=data[q+2]=l; data[q+3]=255;
  }
  const map = new THREE.DataTexture(data,128,128); map.name='alpine/mineral-grain';
  map.wrapS=map.wrapT=THREE.RepeatWrapping; map.generateMipmaps=true;
  map.minFilter=THREE.LinearMipmapLinearFilter; map.magFilter=THREE.LinearFilter; map.needsUpdate=true;
  const material = new THREE.MeshStandardMaterial({ vertexColors:true, roughness, map }); material.name=name; return material;
}
