#!/bin/bash
# Установка и обновление PokéDnD и игрового стола.
# Запуск: sudo bash install.sh <адрес-листа> <адрес-стола>      например: sudo bash install.sh pokednd.example.com poketable.example.com
# Страницы должны быть собраны для этих же адресов (переменные POKEDND_SHEET_URL и POKEDND_TABLE_URL при сборке).
# Можно запускать повторно: настройки nginx и данные игроков не перезаписываются.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
DOMAIN="${1:-}"
TABLE="${2:-}"
WEB=/srv/pokednd
TWEB=/srv/poketable
APP=/opt/pokednd
say() { printf '\n== %s\n' "$*"; }
die() { printf '\n!! %s\n' "$*" >&2; exit 1; }

[ -n "$DOMAIN" ] && [ -n "$TABLE" ] || die "укажите адреса: sudo bash install.sh <адрес-листа> <адрес-стола>"
[ "$(id -u)" = 0 ] || die "запустите через sudo"
say "1. Проверки"
command -v nginx >/dev/null || die "не найден nginx"
command -v certbot >/dev/null || die "не найден certbot"
NODE="$(command -v node || true)"
[ -n "$NODE" ] || die "не найден node: apt install nodejs"
NODE="$(readlink -f "$NODE")"
case "$NODE" in /root/*|/home/*) die "node установлен в домашней папке ($NODE), изолированная служба его не увидит. Поставьте системный: apt install nodejs";; esac
"$NODE" -e 'process.exit(Number(process.versions.node.split(".")[0]) < 18 ? 1 : 0)' || die "нужен Node 18 или новее"
for pair in 8791:pokednd-sync 8792:pokednd-table; do
  if ss -H -tlnp "sport = :${pair%:*}" | grep -q . && ! systemctl is-active --quiet "${pair#*:}"; then die "порт ${pair%:*} занят другой программой"; fi
done
[[ "$TABLE" =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]] && [ "$TABLE" != "$DOMAIN" ] || die "странный адрес стола: $TABLE"
ip4() { getent ahostsv4 "$1" | awk 'NR==1{print $1}'; }
main_ip="$(ip4 "$DOMAIN" || true)"; table_ip="$(ip4 "$TABLE" || true)"
[ -n "$main_ip" ] || die "$DOMAIN не находится в DNS"
[ -n "$table_ip" ] || die "$TABLE ещё не находится в DNS. Добавьте A-запись ${TABLE%%.*} -> $main_ip, подождите несколько минут и запустите снова. Пока ничего не менял."
[ "$main_ip" = "$table_ip" ] || die "$TABLE ведёт на $table_ip, а $DOMAIN на $main_ip. Поправьте A-запись. Пока ничего не менял."
echo "  node: $NODE ($("$NODE" -v))"
echo "  лист: $DOMAIN, стол: $TABLE ($main_ip)"

say "2. Картинки и страница стола"
mkdir -p "$WEB/img/art" "$TWEB" "$APP"
cp "$HERE/site/favicon.ico" "$HERE/site/apple-touch-icon.png" "$WEB/"
cp "$HERE/site/favicon.ico" "$HERE/site/apple-touch-icon.png" "$TWEB/"
cp "$HERE/site/img/sprites.js" "$WEB/img/sprites.js"
cp "$HERE"/site/img/art/*.js "$WEB/img/art/"
ln -sfn "$WEB/img" "$TWEB/img"                       # картинки общие, второй копии на диске нет
cp "$HERE/site-table/index.html" "$TWEB/index.html"
chown -R root:root "$WEB" "$TWEB"
chmod -R u+rwX,go+rX,go-w "$WEB" "$TWEB"

say "3. Службы: листы и стол"
install -m 644 "$HERE/pokednd-sync.js" "$APP/pokednd-sync.js"
install -m 644 "$HERE/pokednd-table.js" "$APP/pokednd-table.js"
chmod 755 "$APP"
start() {   # имя порт
  sed "s#__NODE__#$NODE#; s#__TABLE__#$TABLE#" "$HERE/$1.service" > "/etc/systemd/system/$1.service"
  systemctl daemon-reload
  systemctl enable "$1" >/dev/null 2>&1
  systemctl restart "$1"
  sleep 2
  curl -fsS --max-time 5 "http://127.0.0.1:$2/api/ping" | grep -q pokednd-sync || { journalctl -u "$1" -n 20 --no-pager; die "служба $1 не отвечает (журнал выше)"; }
  echo "  $1 отвечает на 127.0.0.1:$2"
}
start pokednd-sync 8791
start pokednd-table 8792

# nginx и сертификат для одного адреса
site() {   # домен файл-настроек
  local name="$1" conf="/etc/nginx/sites-available/$1"
  if [ -f "$conf" ]; then
    echo "  настройки уже есть, не трогаю: $conf"
  else
    sed "s#__DOMAIN__#$name#g" "$HERE/$2" > "$conf"
    chmod 644 "$conf"
    ln -sf "$conf" "/etc/nginx/sites-enabled/$name"
    nginx -t || { rm -f "/etc/nginx/sites-enabled/$name" "$conf"; die "nginx нашёл ошибку, новые настройки убраны"; }
    systemctl reload nginx
  fi
  if grep -q "ssl_certificate" "$conf"; then
    echo "  $name: сертификат уже подключён"
  else
    certbot --nginx -d "$name" --redirect --non-interactive || die "certbot не выпустил сертификат для $name (вывод выше). Повторите позже: sudo bash install.sh $DOMAIN $TABLE"
  fi
  # если остальные сайты слушают ещё и 8443 (запасной порт), добавляем и этому
  if grep -Rqs "listen 8443" /etc/nginx/sites-enabled/ && ! grep -q "listen 8443" "$conf"; then
    cp "$conf" "/root/$name.nginx.bak"
    sed -i '0,/listen 443 ssl/s//listen 8443 ssl;\n    listen 443 ssl/' "$conf"
    if nginx -t; then systemctl reload nginx; echo "  $name: добавлен порт 8443"; else cp "/root/$name.nginx.bak" "$conf"; echo "  порт 8443 добавить не вышло, оставил как было"; fi
  fi
}

say "4. Адрес стола: nginx и HTTPS"
site "$TABLE" poketable.conf

say "5. Лист: страница, nginx и HTTPS"
grep -q "https://$TABLE/" "$HERE/site/index.html" || die "страница листа собрана для другого адреса стола: пересоберите с POKEDND_TABLE_URL=https://$TABLE"
cp "$HERE/site/index.html" "$WEB/index.html"         # только теперь, когда стол уже отвечает
chmod 644 "$WEB/index.html"
site "$DOMAIN" sheet.conf

say "6. Проверка"
[ -f "$WEB/img/gmax/006-gi.png" ] || echo "  картинок Gigantamax нет (без них фишка остаётся обычной с подсветкой): sudo python3 -I $HERE/fetch-gmax.py $WEB/img/gmax"
[ -f "$WEB/img/mega/symbol.png" ] || echo "  не все картинки мега-эволюции скачаны: sudo python3 -I $HERE/fetch-mega.py $WEB/img/mega"
bad=0
check() {
  local code; code="$(curl -s -o /dev/null --max-time 15 -w '%{http_code}' "${@:3}" "$1" || true)"
  printf '  %-48s %s (ожидается %s)\n' "$1" "$code" "$2"
  [ "$code" = "$2" ] || bad=$((bad+1))
}
check "https://$DOMAIN/" 200
check "https://$DOMAIN/api/ping" 200
check "https://$DOMAIN/api/me" 401
check "https://$DOMAIN/img/sprites.js" 200
check "https://$DOMAIN/apple-touch-icon.png" 200
check "https://$DOMAIN/" 403 -X DELETE
check "http://$DOMAIN/" 301
check "https://$DOMAIN/api/tables" 404
check "https://$TABLE/" 200
check "https://$TABLE/api/ping" 200
check "https://$TABLE/img/sprites.js" 200
check "https://$TABLE/api/me" 404
check "https://$TABLE/" 403 -X DELETE
check "http://$TABLE/" 301
# стол берёт листы с адреса листа: разрешено только ему
check "https://$DOMAIN/api/me" 204 -X OPTIONS -H "Origin: https://$TABLE" -H "Access-Control-Request-Method: GET"
if curl -s -D - -o /dev/null --max-time 15 -H "Origin: https://example.com" "https://$DOMAIN/api/me" | grep -qi '^access-control-allow-origin'; then
  echo "  !! листы разрешены чужому сайту"; bad=$((bad+1)); else echo "  чужим сайтам листы не отдаются"; fi
echo
if [ "$bad" = 0 ]; then echo "Готово: лист https://$DOMAIN/   стол https://$TABLE/"; else echo "!! не сошлось проверок: $bad. Пришлите этот вывод, прежде чем раздавать ссылку."; fi
