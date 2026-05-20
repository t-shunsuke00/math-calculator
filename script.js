// ==========================================
// 初期設定と状態管理
// ==========================================

// math.jsのインスタンス作成（高度な計算のため）
const myMath = math.create(math.all, {});

// 電卓の状態
let currentExpression = '';
let isDegreeMode = true; // デフォルトはDEG
let fractionMode = false; // デフォルトは小数
let ansValue = 0;

// ==========================================
// math.js の三角関数をDEG/RADに対応させる
// ==========================================
['sin', 'cos', 'tan', 'sec', 'cot', 'csc'].forEach(name => {
    const fn = myMath[name];
    myMath.import({
        [name]: function(x) {
            // 変数 x が与えられたとき（グラフ描画時）はそのまま処理
            if (typeof x !== 'number') return fn(x);
            
            // 度数法(DEG)の場合はラジアンに変換して計算
            if (isDegreeMode) {
                return fn(x * Math.PI / 180);
            }
            return fn(x);
        }
    }, { override: true });
});

['asin', 'acos', 'atan', 'atan2'].forEach(name => {
    const fn = myMath[name];
    myMath.import({
        [name]: function(x) {
            const result = fn(x);
            if (typeof result !== 'number') return result;
            
            // 度数法(DEG)の場合は結果を度に戻す
            if (isDegreeMode) {
                return result * 180 / Math.PI;
            }
            return result;
        }
    }, { override: true });
});

// ==========================================
// DOM要素の取得
// ==========================================
const exprDisplay = document.getElementById('expression-display');
const resultDisplay = document.getElementById('result-display');
const btnButtons = document.querySelectorAll('.btn[data-val]');
const btnClear = document.querySelector('[data-action="clear"]');
const btnDelete = document.querySelector('[data-action="delete"]');
const btnEquals = document.querySelector('[data-action="equals"]');
const btnFraction = document.querySelector('[data-action="fraction"]');
const btnAns = document.querySelector('[data-action="ans"]');
const btnNegate = document.querySelector('[data-action="negate"]');
const btnGraph = document.getElementById('graph-btn');
const radDegInputs = document.querySelectorAll('input[name="angle"]');
const graphFormulaDisplay = document.getElementById('graph-formula-display');
const graphCanvas = document.getElementById('graphCanvas');

// ==========================================
// Chart.js グラフの初期化
// ==========================================
let chartInstance = new Chart(graphCanvas, {
    type: 'scatter', // 散布図＋線分で滑らかな関数を描画
    data: {
        datasets: [{
            label: 'y = f(x)',
            data: [],
            borderColor: '#1f6feb',
            backgroundColor: 'rgba(31, 111, 235, 0.2)',
            showLine: true,
            pointRadius: 0, // 点を隠して線だけにする
            borderWidth: 2
        }]
    },
    options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
            x: {
                type: 'linear',
                position: 'bottom',
                min: -5,
                max: 5,
                ticks: { stepSize: 1 },
                grid: { 
                    color: (ctx) => ctx.tick.value === 0 ? '#000000' : '#e0e0e0',
                    lineWidth: (ctx) => ctx.tick.value === 0 ? 2 : 1
                }
            },
            y: {
                type: 'linear',
                min: -5,
                max: 5,
                ticks: { stepSize: 1 },
                grid: { 
                    color: (ctx) => ctx.tick.value === 0 ? '#000000' : '#e0e0e0',
                    lineWidth: (ctx) => ctx.tick.value === 0 ? 2 : 1
                }
            }
        },
        plugins: {
            legend: { display: false },
            zoom: {
                pan: {
                    enabled: true,
                    mode: 'xy',
                },
                zoom: {
                    wheel: {
                        enabled: true,
                    },
                    pinch: {
                        enabled: true
                    },
                    mode: 'xy',
                }
            }
        }
    }
});


// ==========================================
// メインの電卓ロジック
// ==========================================

// 数式文字列をKaTeXでレンダリングする関数
function renderExpression(expr, isError = false) {
    if (isError) {
        exprDisplay.innerHTML = `<span style="color:#ff6b6b; font-size:1rem;">Syntax Error</span>`;
        return;
    }
    
    if (expr === '') {
        exprDisplay.innerHTML = '';
        return;
    }

    try {
        // 未完成の括弧を補完してからパースを試みる
        const validExpr = autoCloseParentheses(expr);
        const node = myMath.parse(validExpr);
        let tex = node.toTex({parenthesis: 'auto'});
        katex.render(tex, exprDisplay, { throwOnError: false });
    } catch (e) {
        // パースエラー時（入力途中など）は、テキストを単純置換して表示
        let fallback = expr
            .replace(/\*/g, ' \\times ')
            .replace(/\//g, ' \\div ')
            .replace(/sqrt\(/g, '\\sqrt{')
            .replace(/nthRoot\(/g, '\\sqrt[n]{')
            .replace(/pi/g, '\\pi');
        katex.render(fallback, exprDisplay, { throwOnError: false });
    }
}

// 結果をKaTeXでレンダリング
function renderResult(resultValue) {
    if (resultValue === undefined || resultValue === null || isNaN(resultValue)) {
        resultDisplay.innerText = 'Error';
        return;
    }

    try {
        // 分数モードの場合の処理
        if (fractionMode && resultValue % 1 !== 0) {
            // 小数を分数に変換
            const frac = myMath.fraction(resultValue);
            // 分母が大きすぎる場合は近似とみなして小数にする
            if (frac.d < 10000) {
                const tex = `\\frac{${frac.n * frac.s}}{${frac.d}}`;
                katex.render(tex, resultDisplay, { throwOnError: false });
                return;
            }
        }
        
        // 通常の小数表示（丸め誤差を補正）
        const formatted = myMath.format(resultValue, { precision: 12 });
        katex.render(formatted, resultDisplay, { throwOnError: false });
    } catch (e) {
        resultDisplay.innerText = resultValue.toString();
    }
}

// 括弧の自動補完（評価前に行う）
function autoCloseParentheses(expr) {
    let tempExpr = expr;
    let openCount = (tempExpr.match(/\(/g) || []).length;
    let closeCount = (tempExpr.match(/\)/g) || []).length;
    while (openCount > closeCount) {
        tempExpr += ')';
        closeCount++;
    }
    return tempExpr;
}

// 式の計算処理
function compute() {
    if (currentExpression === '') return;
    try {
        const validExpr = autoCloseParentheses(currentExpression);
        // 変数xが含まれている場合は計算不能
        if (validExpr.includes('x')) {
            alert('式に変数 x が含まれています。グラフ描画を使用してください。');
            return;
        }

        // 評価の実行
        let result = myMath.evaluate(validExpr);
        ansValue = result; // Ansに保存
        renderResult(result);
    } catch (e) {
        renderResult(null);
    }
}

// ==========================================
// イベントリスナー
// ==========================================

// ボタン入力
btnButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        currentExpression += btn.dataset.val;
        renderExpression(currentExpression);
    });
});

// AC (クリア)
btnClear.addEventListener('click', () => {
    currentExpression = '';
    renderExpression(currentExpression);
    resultDisplay.innerHTML = '0';
});

// DEL (バックスペース)
btnDelete.addEventListener('click', () => {
    if (currentExpression.length > 0) {
        // 複数文字の関数（sin( など）をまとめて消す工夫も可能ですが、今回は単純に1文字削除
        currentExpression = currentExpression.slice(0, -1);
        renderExpression(currentExpression);
    }
});

// ＝ (計算)
btnEquals.addEventListener('click', compute);

// S⇔D (分数切替)
btnFraction.addEventListener('click', () => {
    fractionMode = !fractionMode;
    // 既に計算結果がある場合は再描画
    if (currentExpression !== '') {
        compute();
    }
});

// Ans (直前の答え)
btnAns.addEventListener('click', () => {
    currentExpression += 'ansValue'; // 変数として代入
    renderExpression(currentExpression);
});

// +/- (符号反転 - 単純に式を括弧でくくって -1 をかける)
btnNegate.addEventListener('click', () => {
    if (currentExpression !== '') {
        currentExpression = `(-(${currentExpression}))`;
        renderExpression(currentExpression);
    }
});

// DEG / RAD 切替
radDegInputs.forEach(input => {
    input.addEventListener('change', (e) => {
        isDegreeMode = e.target.value === 'deg';
        if (currentExpression !== '') compute();
    });
});

// ==========================================
// グラフ描画機能
// ==========================================
btnGraph.addEventListener('click', () => {
    if (currentExpression === '') return;

    const validExpr = autoCloseParentheses(currentExpression);
    
    try {
        // 数式をコンパイル
        const compiled = myMath.compile(validExpr);
        
        const dataPoints = [];
        // xの範囲 -100 から 100 までを0.1刻みで計算（ズームアウト対応）
        for (let x = -100; x <= 100; x += 0.1) {
            // isDegreeModeの考慮: math.jsのsin等は上でオーバーライド済み
            let y;
            try {
                y = compiled.evaluate({ x: x });
            } catch (err) {
                continue; // xが定義域外（例: log(-1)）の場合はスキップ
            }
            
            // 無限大や複素数の場合はスキップ
            if (typeof y === 'number' && isFinite(y)) {
                dataPoints.push({ x: x, y: y });
            }
        }

        // グラフの更新
        chartInstance.data.datasets[0].data = dataPoints;
        chartInstance.update();

        // グラフ上部の式表示を更新 (KaTeX)
        const tex = myMath.parse(validExpr).toTex();
        katex.render(`y = ${tex}`, graphFormulaDisplay, { throwOnError: false });
        
        // スマホの場合はグラフまでスクロール
        if (window.innerWidth <= 768) {
            document.querySelector('.graph-section').scrollIntoView({ behavior: 'smooth' });
        }

    } catch (e) {
        alert("グラフが描画できません。数式が正しいか（例: 2*x ではなく 2x も許容しますが、エラーになる場合は 2*x を試してください）確認してください。");
    }
});

// ==========================================
// キーボード入力サポート
// ==========================================
document.addEventListener('keydown', (e) => {
    const key = e.key;
    
    // スペースキーなどでボタンが誤爆するのを防ぐ
    if (key === 'Enter' || key === ' ') e.preventDefault();

    if ((key >= '0' && key <= '9') || key === '.' || key === 'x') {
        currentExpression += key;
        renderExpression(currentExpression);
    } else if (key === '+' || key === '-' || key === '*' || key === '/' || key === '^' || key === '(' || key === ')') {
        currentExpression += key;
        renderExpression(currentExpression);
    } else if (key === 'Enter' || key === '=') {
        compute();
    } else if (key === 'Backspace') {
        currentExpression = currentExpression.slice(0, -1);
        renderExpression(currentExpression);
    } else if (key === 'Escape') {
        currentExpression = '';
        renderExpression(currentExpression);
        resultDisplay.innerHTML = '0';
    }
});
