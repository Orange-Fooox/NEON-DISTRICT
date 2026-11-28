# Использованные материалы

Все перечисленные 3D-модели опубликованы под CC0 1.0. Их разрешено изменять, использовать и распространять, включая коммерческие проекты.

| Файл | Материал | Источник |
|---|---|---|
| assets/player-car.glb | Red Sports Car, 19,408 triangles | [Mint](https://mint.gg/free-3d-models/red-sports-car) |
| assets/police-car.glb | Black and White Police Car, 19,778 triangles | [Mint](https://mint.gg/free-3d-models/black-and-white-police-car) |
| assets/black-suv.glb | Black SUV, 19,974 triangles | [Mint](https://mint.gg/free-3d-models/black-suv) |
| assets/silver-sedan.glb | Silver Sedan Car, 19,736 triangles | [Mint](https://mint.gg/free-3d-models/silver-sedan-car) |
| assets/hansaplatz_1k.hdr | Ночной городской HDRI | [Poly Haven — Hansaplatz](https://polyhaven.com/a/hansaplatz) |

HDRI Hansaplatz сделан Greg Zaal и распространяется по CC0. Модели Mint — CC0 1.0 Universal. Основные здания, фасады, фонари, гидранты, автомобили и ночное окружение используются как импортированные GLTF/HDRI-ассеты. Фасадные и дорожные материалы не рисуются через Canvas: они загружаются как сканированные PBR-карты. Геометрия дорожного полотна и разметки пока собирается игровым движком для бесшовной прокладки улиц; дождь, дым, рябь и интерфейс остаются кодовыми игровыми эффектами.

Three.js подключается с jsDelivr во время запуска.


## Дополнительные материалы 0.29.0

| Файл | Материал | Источник и условия |
|---|---|---|
| assets/textures/asphalt-* | Asphalt 033, 2K PBR, surface photogrammetry | [ambientCG — Asphalt 033](https://ambientcg.com/view?id=Asphalt033), CC0 1.0 |
| assets/textures/concrete-* | Concrete 049, 2K PBR, surface photogrammetry | [ambientCG — Concrete 049](https://ambientcg.com/view?id=Concrete049), CC0 1.0 |
| assets/audio/darkness_road_climax_remake_bpm180.mp3 | Darkness Road Climax Remake, 180 BPM, loopable racing techno | [MintoDog — OpenGameArt](https://opengameart.org/content/darkness-roadremeke), CC0 |

Сканированные PBR-карты и MP3 автоматически устанавливаются скриптом tools/install-assets.ps1 при запуске start.bat. Сами файлы не хранятся в Git-репозитории; они скачиваются с исходных страниц авторов и ambientCG.


## Городская архитектура и ночное окружение 0.31.0

| Файл | Материал | Источник и условия |
|---|---|---|
| assets/city/facade/scene.gltf и зависимости | Modular Urban Apartments Facade, около 118k triangles, PBR GLTF | [Poly Haven — Modular Urban Apartments Facade](https://polyhaven.com/a/modular_urban_apartments_facade), автор James Ray Cock, CC0 1.0 |
| assets/hdr/modern_buildings_night_4k.hdr | Modern Buildings Night, 4K HDRI ночного Берлина | [Poly Haven — Modern Buildings Night](https://polyhaven.com/a/modern_buildings_night), автор Greg Zaal, CC0 1.0 |

Загрузки разрешаются через официальный [Poly Haven API](https://polyhaven.com/our-api) с уникальным User-Agent. В меню отображается отметка Powered by Poly Haven согласно условиям API.


## Дополнительные городские GLTF-ассеты 0.32.0

| Файл | Модель | Источник / лицензия |
|---|---|---|
| assets/city/factory/scene.gltf | Modular Factory Facade, 175k triangles | [Poly Haven](https://polyhaven.com/a/modular_factory_facade), James Ray Cock, CC0 1.0 |
| assets/city/street-lamp/scene.gltf | Street Lamp 01, 31k triangles, 3.9m high | [Poly Haven](https://polyhaven.com/a/street_lamp_01), Josh Dean, CC0 1.0 |
| assets/city/hydrant/scene.gltf | Fire Hydrant, 86k triangles, weathered paint and metal | [Poly Haven](https://polyhaven.com/a/fire_hydrant), Gonçalo Felício, CC0 1.0 |
