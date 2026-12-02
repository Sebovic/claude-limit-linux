# Claude Usage na hornej lište

GNOME rozšírenie, ktoré ukazuje využitie limitov Claude Code na hornej lište: panáčik Claude Code a dva krúžky (`5h ◔ 7d ◔`). Po kliknutí sa otvorí menu ako v Claude: pásik, percentá a čas resetu pre každý limit. Kým Claude Code pracuje, panáčik vytiahne laptop a ťuká doň.

<p align="center"><img src="docs/images/demo.gif" alt="Ukazovateľ: panáčik ťuká, kým Claude pracuje, a krúžok zožltne pri vysokom limite" width="100%"></p>

Overené na Ubuntu 26.04, GNOME Shell 50.1, Wayland, Claude Code 2.1.331.

Podrobná dokumentácia je po anglicky: [README.md](README.md) a priečinok [docs](docs).

## Ako to funguje

```
Claude Code odpovie → mod topbar-limits zapíše limity do súboru → rozšírenie súbor prečíta
```

- Mod (`mod/topbar-limits`) beží vo vnútri Claude Code. Server posiela stav limitov s odpoveďami a mod ho pri zmene zapíše do `~/.local/state/claude-usage/limits.json` (percentá a čas resetu, nič iné).
- Rozšírenie sleduje len tento súbor. Nepripája sa na internet, nečíta prihlasovací token a nespúšťa žiadny program.
- Krúžok aj pásik sú modré, od 70 % žlté, od 90 % červené.

## Pracujúci panáčik

```
začne ťah → mod zapíše activity/<session>.json → panáčik ťuká → ťah skončí → panáčik stojí
```

- Mod pri začiatku ťahu (aj subagenta) zapíše `{"busyUntil": čas}` a každých 30 s ho posunie o 90 s dopredu. Po skončení posledného ťahu zapíše `0`.
- Keď Claude Code spadne alebo ho zabiješ, zápis sa prestane obnovovať a panáčik sa zastaví najneskôr do 90 sekúnd.
- Pri otázke s možnosťami a pri schvaľovaní plánu panáčik stojí. Pri bežnom povolení nástroja ťuká ďalej, lebo ťah stále beží.
- Stačí, aby pracovala jedna z otvorených sessions.
- Animácia (33 snímok po 100 ms) je uložená v `extension/lib/frames.js`.
- Značky staršie ako deň rozšírenie maže, ale len v obyčajnom priečinku, nie cez odkaz (symlink).
- Značku, ktorá hlási prácu viac ako 5 minút dopredu, rozšírenie ignoruje.

## Inštalácia

1. Stiahni repozitár a nainštaluj rozšírenie aj mod:

```bash
git clone https://github.com/Sebovic/claude-limit-linux.git
cd claude-limit-linux
bash install.sh
```

2. Odhlás sa a prihlás (Wayland inak nové rozšírenie nenačíta).
3. Pošli správu v Claude Code (karta Code v appke alebo `claude` v termináli). Session, ktorá bola otvorená pred inštaláciou, môže nový mod načítať až po svojom ďalšom ťahu alebo po reštarte appky.

Mod sa skopíruje do `~/.claude/skills/topbar-limits`, odkiaľ ho Claude Code načíta v každej novej session. Nastavenia Claude Code sa nemenia. Overiť sa dá takto (hľadaj `topbar-limits@skills-dir`):

```bash
claude plugin list
```

## Čo čakať

- Čísla sa menia vtedy, keď ich dostane Claude Code: s jeho odpoveďou, aj uprostred práce, a na lište sú do desatiny sekundy po zápise. Spotreba z bežného chatu alebo mobilu sa ukáže až pri jeho ďalšej odpovedi.
- Okno s limitmi v appke sa pýta priamo servera, takže počas práce môže byť o jednu odpoveď vpredu.
- Po zapnutí počítača vidíš naposledy uložené hodnoty.
- Súbor väčší ako 64 kB a čokoľvek, čo nie je obyčajný súbor, rozšírenie nečíta.
- V čase resetu krúžok hneď spadne na nulu a menu ukáže „Waiting for new data“, kým Claude Code znova neodpovie. Po prebudení z uspania sa to dorovná hneď.
- Samostatné limity po modeloch ani názov plánu sa takto získať nedajú.

Po zamknutí obrazovky GNOME rozšírenie vypne a po odomknutí zapne.

## Záťaž

- Žiadna sieť a žiadny ďalší proces.
- Rozšírenie číta malé súbory len keď sa zmenia. Pravidelný časovač nemá: nastaví si jediný budík na najbližší reset (najviac na hodinu dopredu, potom ho nastaví znova) a počúva prebudenie z uspania. Krúžky sa kreslia len pri zmene.
- Keď Claude nepracuje, animácia nemá žiadny časovač. Keď pracuje, panáčik sa prekreslí 10× za sekundu.
- V neviditeľnom GNOME sa za 60 s bez zmeny dát neprekreslilo nič, nové dáta sa ukázali asi 55 ms po zápise a reset asi 55 ms po svojom čase.
- Merané v neviditeľnom GNOME (softvérové kreslenie, 1600×900): bez práce asi 0,07 % jedného jadra (ako s vypnutým rozšírením), pri animácii 1,4 – 1,6 %. Na skutočnej obrazovke meranie neprebehlo.
- Mod pri jednom meraní zabral v Claude Code asi 15 ms na jeden zápis limitov.

## Riešenie problémov

| Čo vidíš | Čo urobiť |
|---|---|
| „Send a message in Claude Code to load limits“ | pošli správu v Claude Code; ak to ostane, over `claude plugin list` a spusti `bash install.sh` |
| „Unknown data format“ | spusti `bash install.sh`; ak to ostane, zmenil sa formát v Claude Code |
| Čísla sa nemenia | over čas úpravy súboru `limits.json` po odpovedi Claude Code |
| Panáčik neťuká | po odpovedi over `ls ~/.local/state/claude-usage/activity`; ak je prázdny, reštartuj appku a over `claude plugin list` |
| Na lište nič | `gnome-extensions info claude-limit-linux@sebovic.github.io` |

Log:

```bash
journalctl --user -b | grep -i claude-usage
```

Uložené limity:

```bash
cat ~/.local/state/claude-usage/limits.json
```

## Po aktualizácii

- Mody sú v Claude Code novinka. Ak po aktualizácii prestanú čísla chodiť, spusti `claude plugin validate mod/topbar-limits` a `claude plugin test mod/topbar-limits`.
- Ak sa po upgrade Ubuntu rozšírenie nezobrazí a `gnome-extensions info` hlási `OUT OF DATE`, doplň číslo novej verzie GNOME do `shell-version` v `extension/metadata.json`, spusti `bash install.sh` a odhlás sa.

## Testy

```bash
gjs -m test/usage.test.js
```

```bash
gjs -m test/watch.test.js
```

```bash
gjs -m test/activity.test.js
```

```bash
gjs -m test/sprite.test.js
```

```bash
GIO_USE_VFS=local dbus-run-session -- gjs -m test/alarm.test.js
```

```bash
claude plugin test mod/topbar-limits
```

## Predošlá verzia

Prvá verzia sa pýtala servera cez internet. Server ju po dlhšom používaní začal obmedzovať (chyba 429), preto sa prešlo na lokálny mod. V repozitári nie je.

## Odstránenie

```bash
bash uninstall.sh
```

## Licencia a poznámky

Kód je pod licenciou [MIT](LICENSE). Projekt nie je spojený s Anthropic. „Claude“ a „Claude Code“ sú ochranné známky Anthropic a panáčik predstavuje maskota Claude Code, na ktorého sa licencia MIT nevzťahuje.
