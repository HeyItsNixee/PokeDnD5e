PokéDnD и игровой стол: установка на свой сервер (Debian/Ubuntu, nginx, certbot, Node.js 18+)

0. Подготовьте два адреса одного сервера: для листа и для стола (A-записи на один IP),
   например pokednd.example.com и poketable.example.com.

1. Соберите страницы под свои адреса (см. README.md в корне репозитория):

     POKEDND_SHEET_URL=https://pokednd.example.com POKEDND_TABLE_URL=https://poketable.example.com \
       python3 -I build.py <путь к репозиторию poke5e>
     python3 -I deploy/make_install.py

2. Загрузите build/pokednd-install.zip на сервер (например, в /root) и выполните:

     cd /root && python3 -m zipfile -e pokednd-install.zip .
     sudo bash pokednd/install.sh pokednd.example.com poketable.example.com

   Установщик выпустит сертификаты, запустит две службы и проверит адреса: коды должны совпасть с "ожидается".

Обновление: загрузить новый архив и повторить пункт 2. Листы игроков и настройки nginx сохраняются.
После обновления перезагрузите страницу на всех устройствах.

Данные:
  листы игроков   /var/lib/private/pokednd         (это и надо копировать для резервной копии)
  столы и карты   /var/lib/private/pokednd-table
Журналы: journalctl -u pokednd-sync -n 50   и   journalctl -u pokednd-table -n 50

Выключить только стол:
     sudo systemctl disable --now pokednd-table
Выключить всё:
     sudo systemctl disable --now pokednd-sync pokednd-table
     sudo rm /etc/nginx/sites-enabled/<адрес-листа> /etc/nginx/sites-enabled/<адрес-стола>
     sudo systemctl reload nginx
