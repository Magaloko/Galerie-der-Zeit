# Подписи уникальных предметов: опубликовано

2026-11-20 21:12 UTC. Пользователь разрешил публикацию: «Опубликовать».

Убраны «Последний экземпляр» в Telegram-карточке и web-корзине; варианты товара и web-sidebar показывают наличие без числового остатка. Каждый предмет Galerie du Temps — уникальный экземпляр. Складские проверки, бронь, продажа и данные не менялись.

PR [55](https://github.com/Magaloko/GalerieDuTemps/pull/55), проверенный head de610c2848b74b7f24ad3e0c44c8ce17da63af7b, merge 0afbe8583f595dfde700b2e6440c7b42a9329dea. Tree обоих коммитов bf50296ada3b4bfcaf0e4ddc1ed54342b86d8860.

CI PR: Build44815332155 green; Test44815332212 green, 1566/1566 тестов в230 файлах дважды, включая coverage; миграции/schema green. Ранее16 целевых тестов покупки/рендера green, ESLint0errors/2 прежних предупреждения в корзине. Main Build44817383993 green, schema green; повторный main Test44817384057 ещё выполняется на момент отчёта, его итог здесь не заявлен. Повторять полный локальный прогон после этих проверок не требовалось.

Coolify4227 (kfvcfkyoedxg0rb5l1ntsjcf) finished2026-11-20 21:11:10UTC. Контейнер89ce45530c8b healthy, image ifw5pynmog6mou09fo57wsk6:0afbe8583f595dfde700b2e6440c7b42a9329dea. Google build/runtime=true сохранён. Rollback image rollback/galeriedutemps:before-unique-item-labels-20261120; защищённая исходная snapshot в /root/backups/galeriedutemps/unique-item-labels-release-20261120.

Live GET-проверка2026-11-20T21:12:25Z: healthok, каталог, web-карточка, TG-карточка и корзина200. В опубликованном HTML и21 загружаемом JS-ресурсе нет «Последний экземпляр», все ресурсы200. Это проверка HTTP/SSR/ресурсов, не новая визуальная браузерная приёмка. Доказательство docs/verification/unique-item-labels-20261120/live-http.json.

Сравнение бизнес-таблиц до/после по полным хешам: changed_tables=[];108 товаров,3 клиента,4 заказа,6 лидов,5 пользователей,5 позиций заказов,2 канальных аккаунта,5 сообщений лидов,134 миграции. ENV и mount неизменны. Только GET-пробы; никаких сообщений, заказов или искусственных событий аналитики не создавалось.

Финальный docs-only push остаётся на feature-ветке и не запускает повторный production rollout.
