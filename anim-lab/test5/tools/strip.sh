#!/bin/bash
# strip.sh outdir seq t0 n fps "ang:dist ang:dist" lane(A|B|S|all) cols
OUT=$1;SEQ=$2;T0=$3;N=$4;FPS=$5;VIEWS=$6;LANE=${7:-A};COLS=${8:-8}
mkdir -p $OUT;V=$(for v in $VIEWS;do a=${v%%:*};d=${v##*:};printf '["%s","%s"],' $a $d;done)
printf 'window.__args={seq:"%s",t0:%s,n:%s,fps:%s,views:[%s]};\n' $SEQ $T0 $N $FPS "${V%,}" > $OUT/args.js
cat $OUT/args.js /home/user/practice-rpg/anim-lab/test5/tools/strip.js > $OUT/run.js
node /home/user/practice-rpg/anim-lab/test5/tools/run.mjs "anim-lab/page/knight5.html?test" $OUT/run.js $OUT/out.json 1500x750 2>&1 | grep -v "console: " 
python3 /home/user/practice-rpg/anim-lab/test5/tools/sheet.py $OUT $LANE $COLS "$VIEWS"
