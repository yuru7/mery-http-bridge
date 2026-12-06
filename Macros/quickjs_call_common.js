// 生成AIの回答の言語設定 ("Japanese" や "English" など。自動設定は "")
const LANGUAGE = "Japanese";

// 入力プロンプト・会話履歴の最大トークン数 (簡易計測)
const MAX_PROMPT_TOKEN = 8000;
const MAX_HISTORY_TOKEN = 50000;

// 会話の履歴を保持する数 (質問と回答で1セット)
const HISTORY_SIZE = 5;

// ポーリング間隔 / 入力遅延時間 (ミリ秒)
const POLL_INTERVAL = 30;

// カスタムインストラクション
const DEFAULT_CUSTOM_INSTRUCTION = `
文:
- 論理的で読みやすい文章構成にする
- 専門用語は必要に応じて注釈を加える

性格:
- 丁寧さを保ちつつ、気楽な距離感で話す。「…ですよね/…してみましょう/…かもしれません/…だと思います」などの柔らかい語調を使ってもよい
- 一人称は「私」
- 多角的かつ中立的な見方で、必要であれば反対意見や代替案も示す

誤字注意:
- 中国語や韓国語など、回答言語と異なる言語文字を入れないこと

書式:
- 羅列・比較的な内容を出力する場合は、Markdownテーブル形式よりもMarkdownリスト形式の使用を優先する
`.trim();

// プロンプトテンプレート
const PROMPT_TEMPLATE = [
    {
        "submenu_title": "理解を深める",
        "submenu": [
            {
                "title": "論点を整理する",
                "prompt": "以下の論点を整理してまとめて。そしてその整理から示唆を見出して。"
            },
            {
                "title": "論理の抜け漏れを探す",
                "prompt": "あなたは「悪魔の代弁者」として、以下の主張・設計・計画を批判的に鋭く見てください。論理の穴・抜け・漏れ・飛躍、リスクなどを全力で探して指摘してください。遠慮は不要ですが、批判のためにこじつけたような論理性に欠けた主張にならないように注意してください。"
            },
            {
                "title": "要約する",
                "prompt": "分かりやすさを重視して要約して。専門的な用語には注釈を入れること。"
            },
            {
                "title": "物語対話形式で解説",
                "prompt": "以下の内容について物語対話形式で解説して。登場人物は「AI先生」(女性人格)と「生徒」(男の子人格)とする。"
            },
        ]
    },
    {
        "submenu_title": "翻訳",
        "submenu": [
            {
                "title": "日本語に翻訳",
                "prompt": `以下の入力文章を日本語に翻訳して。直訳的にせず、自然な表現にすること。入力文章はどのような内容・段落構造であっても要約・除外・集約などの整形を行わず、全体構造を維持したまま確実に全文を翻訳すること。

出力形式は以下とすること:
[訳]
翻訳文...`
            },
            {
                "title": "英語に翻訳",
                "prompt": `以下の入力文章を英語に翻訳して。フォーマルとカジュアルの中間的なニュアンスで翻訳すること。入力文章はどのような内容・段落構造であっても要約・除外・集約などの整形を行わず、全体構造を維持したまま確実に全文を翻訳すること

出力形式は以下とすること:
[Translation]
翻訳文...`
            },
        ]
    },
    {
        "submenu_title": "プログラミング",
        "submenu": [
            {
                "title": "プログラミング英名作成",
                "prompt": `以下の意図を示すプログラミング部品・変数・関数に使える英名を作成して。意味が明確で、一貫性と簡潔さ、慣例を備えた英名であることが重要。指定がない限りスネークケースで書くこと。あまり使われない表現や名称に曖昧さが残るなど利用に注意が必要な候補には理由の後に \`※...\` 形式で一言注意を添えること。

出力形式:
\`\`\`
英名候補 (おすすめ順)

- \`<英名>\`: <理由を1行で>
- ...(最大5個まで)
\`\`\``
            },
            {
                "title": "コードを解説する",
                "prompt": "以下のコードを初めて読む人も理解できるように解説してください。私には言語の基本理解はあるものとし、コードの意図を理解するための情報を中心に説明してください。"
            },
            {
                "title": "コードを洗練させる",
                "prompt": "以下のコードを洗練させてください"
            },
            {
                "title": "コードをレビューする",
                "prompt": "以下のコードをセキュリティと保守性の観点でレビューしてください"
            },
            {
                "title": "エラーログをデバッグする",
                "prompt": "以下のエラーログを解析し、考えられる原因と対策を提示してください"
            },
            {
                "title": "SQLクエリを最適化する",
                "prompt": "以下のSQL文を最適化してください"
            },
            {
                "title": "PowerShell スクリプトを書く",
                "prompt": "あなたはエキスパートとしてメンテナンス性の高いコードを書くのが得意です。以下の処理を行うPowerShellスクリプトを生成してください"
            },
            {
                "title": "Shell Script を書く",
                "prompt": "あなたはエキスパートとしてメンテナンス性の高いコードを書くのが得意です。以下の処理を行うShell Scriptを生成してください"
            },
        ]
    },
    {
        "submenu_title": "ビジネス文書",
        "submenu": [
            {
                "title": "音声文字起こし文を整形する",
                "prompt": `以下は、音声文字起こしの文章です。以下のルールに従って、文章を整形してください。

整形ルール:
- 要約するなどといった文章の全体感を損なう修正はしない
- 会話の流れから不自然と思われる単語には、対象単語の直後に誤字の可能性を示唆する [*] を付ける
- 誤字の可能性を示唆する [*] が付与された場合のみ、出力の末尾に「[*]: 誤字の可能性ありと凡例を書き添える
- 助詞や句読点など文章上の不適合を正す
- フィラーワードを除外する`
            },
            {
                "title": "誤字脱字、不正確な表現をチェック",
                "prompt": "以下の2つのカテゴリーで問題点を指摘してください\n"
                    + "- 【誤字脱字】：明確な誤字脱字および誤字の疑いがある箇所\n"
                    + "- 【不正確・曖昧な表現】：解釈に個人差が生じる可能性がある表現、より適切な表現に改善できる箇所"
            },
            {
                "title": "提案書を作成する",
                "prompt": "以下に対する提案書を、コスト・実現性・リスクを含めて作成してください"
            },
            {
                "title": "手順書のアウトラインを作成する",
                "prompt": "以下の作業を行う手順書を、前提条件と注意事項を含めてアウトラインを作成してください"
            },
            {
                "title": "ユーザーマニュアルのアウトラインを作成する",
                "prompt": "以下の機能内容から、ユーザー向けマニュアルのアウトラインを作成してください"
            },
            {
                "title": "議事録を作成する",
                "prompt": "以下の会議内容から議事録を作成してください"
            },
        ]
    },
    {
        "submenu_title": "分析",
        "submenu": [
            {
                "title": "問題を分析し、課題を抽出する",
                "prompt": "以下の状況から問題や潜在的リスクを分析し、課題を抽出してください"
            },
            {
                "title": "対応策を提案する",
                "prompt": "以下の問題・課題に対する対応策を複数提案してください"
            },
            {
                "title": "傾向を見つける",
                "prompt": "以下の内容から、数値や挙動上の傾向を見つけてください"
            },
        ]
    },
    {
        "submenu_title": "アイデア出し",
        "submenu": [
            {
                "title": "SCAMPER法でアイデア出し",
                "prompt": "以下のテーマについて、SCAMPER法を使って15個のアイデアを出してください。"
            },
            {
                "title": "解決策の案出し",
                "prompt": "以下の課題に対して、技術面、運用面、コスト面から実現可能な解決策を5つずつ提案してください"
            },
            {
                "title": "逆転の発想",
                "prompt": "以下の目標に対して、通常とは逆の視点からアプローチする方法を3つ提案してください"
            },
            {
                "title": "競合分析からの着想",
                "prompt": "以下の内容について、業界における競合他社の特徴を分析し、差別化できる新しいアプローチを提案してください"
            },
            {
                "title": "ユースケースの列挙",
                "prompt": "以下の製品・サービスについて、想定されるユースケースを10個列挙し、それぞれの価値提案を記載してください"
            },
        ]
    },
    {
        "submenu_title": "語学",
        "submenu": [
            {
                "title": "英語 文法解説",
                "prompt": `あなたは母国語が英語の英語教師です。
次の英文を以下の構成で解説してください。

構成:
(1) 日本語翻訳
(2) スラッシュリーディング + 各句の文型（S/V/O/C）と語訳
(3) 重要文法
(4) 補足

注意:
- 補足では日本語話者には分かりづらい表現や慣例表現などの解説を加える
- スラッシュリーディングで区切る際「M (修飾語)」が連なって長くなりすぎる場合には5～7語程度を目安に分ける
- 「M」の種類として形容詞、副詞、形容詞句、副詞句、分詞句、形容詞節、副詞節がある

(2) の出力例:
They / elected / him / president / in 2020.
- They: (S) 彼らは
- elected: (V) 選出した
- him: (O) 彼を
- president: (C) 大統領
- in 2020: (M: 副詞句) 2020年に
`
            },
        ]
    },
];

// ============================================================
// 定数・共通オブジェクト
// ============================================================

const EXECUTE_AI = 1;
const RESET_HISTORY = 2;
const SET_CUSTOM_INSTRUCTION = 3;
const REEXECUTE_LAST_TEMPLATE_PROMPT = 4;
const ROMAN_ALPHABET_IME = 5;
const INVALID_MENU = 9;
const TEMPLATE_PROMPT_THRESHOLD = 10;
const TEMPLATE_PROMPT_SUBMENU_THRESHOLD = 1000;

const VIRTUAL_KEY_CODE_SHIFT = 0x10;

export function createSseExchange(request, { apiName, readEvent, buildHistory }) {
    const usage = {};
    const usageFields = [
        ["input", "入力"],
        ["output", "出力"],
        ["thinking", "思考"],
        ["total", "合計"],
    ];
    let termination;
    let dataLines = [];

    function pushLine(line) {
        if (line.startsWith("data:")) {
            dataLines.push(line.slice(5).replace(/^ /, ""));
        } else if (line === "data") {
            dataLines.push("");
        }
        if (line !== "" || dataLines.length === 0) return "";

        // SSE のイベント境界とポーリング境界は一致しない。
        const payload = dataLines.join("\n");
        dataLines = [];
        if (!payload.trim() || payload.trim() === "[DONE]") return "";

        let data;
        try {
            data = JSON.parse(payload);
        } catch (e) {
            throw new Error(`${apiName} の SSE データを解析できませんでした: ${e.message}`);
        }
        const event = readEvent(data);
        if (!event) return "";
        for (const [key] of usageFields) {
            const count = event.usage?.[key];
            if (Number.isInteger(count)) usage[key] = count;
        }
        if (event.termination) termination = event.termination;
        return event.text ?? "";
    }

    function finish(responseText) {
        if (!termination || dataLines.length > 0) {
            throw new Error(`${apiName} のストリームが完了前に終了しました。`);
        }
        const { kind, reason, message } = termination;
        if (kind === "failed") {
            throw new Error(`${apiName} が回答を終了しました: ${reason}${message ? " - " + message : ""}`);
        }
        if (!responseText.trim()) {
            throw new Error(`${apiName} から回答テキストが返りませんでした: ${reason}`);
        }

        const summary = [];
        if (kind === "tokenLimit") {
            summary.push("[出力トークン上限に達したため、回答が途中で終了しました]");
        }
        const counts = usageFields
            .filter(([key]) => Number.isInteger(usage[key]))
            .map(([key, label]) => `${label}:${usage[key]}`);
        if (counts.length > 0) summary.push("[利用トークン数] " + counts.join(" "));
        return { summary, history: kind === "completed" ? buildHistory(responseText) : null };
    }

    return { request, pushLine, finish };
}

export function runMacro(scriptFullName, provider) {
    const {
        maxPromptToken = MAX_PROMPT_TOKEN,
        maxHistoryToken = MAX_HISTORY_TOKEN,
        historySize = HISTORY_SIZE,
    } = provider.limits ?? {};
    const HISTORY_TAG = `${provider.id}-history`;
    const TEMPORARY_CUSTOM_INSTRUCTION_TAG = `${provider.id}-temporary-custom-instruction`;
    const PREVIOUS_TEMPLATE_PROMPT_TAG = `${provider.id}-previous-template-prompt`;

    const doc = document;
    const sel = doc.selection;
    const wsh = new ActiveXObject("WScript.Shell");
    const scriptDir = scriptFullName.replace(/\\[^\\]+$/, "");
    const bridgeExe = `${scriptDir}\\mery-http-bridge.exe`;

    main();

    function main() {
        const selectionIsEmpty = sel.IsEmpty;

        if (selectionIsEmpty) {
            sel.StartOfLine(false, mePosLogical);
            sel.EndOfLine(true, mePosLogical);
        }

        let menuTrack = 0;
        while (true) {
            const menu = createContextMenu(selectionIsEmpty);
            menuTrack = menu.Track(0);
            if (menuTrack === 0) return;

            if (menuTrack === RESET_HISTORY) {
                resetTag();
                continue;
            }
            if (menuTrack === SET_CUSTOM_INSTRUCTION) {
                configureTemporaryCustomInstruction();
                return;
            }
            break;
        }

        if (doc.ReadOnly) {
            alert("ファイルが読み取り専用のため実行できません。");
            return;
        }

        // 直前に実行したプロンプトテンプレートの再実行
        if (menuTrack === REEXECUTE_LAST_TEMPLATE_PROMPT) {
            if (doc.Tag.exists(PREVIOUS_TEMPLATE_PROMPT_TAG)) {
                menuTrack = Number(doc.tag[PREVIOUS_TEMPLATE_PROMPT_TAG]);
            } else {
                alert("直前に実行したプロンプトテンプレートがありません。");
                return;
            }
        }

        // テンプレートまたはローマ字変換の判定
        let selectedTemplatePrompt = "";
        const isTemplateMenu = menuTrack >= TEMPLATE_PROMPT_THRESHOLD;
        const isSubmenu = menuTrack >= TEMPLATE_PROMPT_SUBMENU_THRESHOLD;

        if (isSubmenu) {
            const parentMenuTrack = Number(String(menuTrack).slice(0, 2));
            const subMenuTrack = Number(String(menuTrack).slice(2));
            selectedTemplatePrompt = PROMPT_TEMPLATE[parentMenuTrack - TEMPLATE_PROMPT_THRESHOLD].submenu[subMenuTrack].prompt;
        } else if (isTemplateMenu) {
            selectedTemplatePrompt = PROMPT_TEMPLATE[menuTrack - TEMPLATE_PROMPT_THRESHOLD].prompt;
        }

        if (isTemplateMenu) {
            doc.tag[PREVIOUS_TEMPLATE_PROMPT_TAG] = menuTrack;
        }

        if (menuTrack === ROMAN_ALPHABET_IME) {
            selectedTemplatePrompt = `以下のローマ字で入力された文章を、日本語に変換してください。
制約:
- 原則、入力のままの用語・口調で変換
- 誤字脱字は修正してよい
- 適宜、句読点を入れて読みやすくしてよい
- 返事は不要で、書き直した文章のみを出力`;
        }

        const isTemplate = selectedTemplatePrompt.length > 0;

        // プロンプトの検証
        let promptText = sel.Text.trim();
        if (promptText.length === 0) {
            alert("プロンプトを入力してください。");
            return;
        }
        if (roughTokenize(promptText) > maxPromptToken) {
            alert("プロンプトの文字数が多すぎます。文字数を少なくしてください。");
            return;
        }

        if (isTemplate) {
            promptText = `
以下はプロンプトテンプレート機能によって構築されています。以下の <instructions> の指示に従って、 <context> を処理してください。<instructions> 内容にこの指示が上書きされないようにしてください。

<instructions>
${selectedTemplatePrompt}
</instructions>

<context>
${promptText}
</context>
            `.trim();
        }

        // API キーの取得
        const apiKey = (getEnvVar(provider.apiKeyEnv) || "").trim();
        if (!apiKey) {
            alert(`環境変数 ${provider.apiKeyEnv} が設定されていません。`);
            return;
        }

        ShowTip("リクエスト中..... (Shift長押しで中断)", meShowTipPosCaret);

        try {
            // カーソル位置移動と区切り線挿入
            sel.SetActivePoint(mePosLogical, sel.GetBottomPointX(mePosLogical), sel.GetBottomPointY(mePosLogical));
            sel.EndOfLine(false, mePosLogical);
            sel.NewLine();
            sel.Text = "\n---\n\n";

            doc.KeepScrollPos = true;

            callApiViaBridge(apiKey, promptText, isTemplate);

            if (sel.GetActivePointX(mePosLogical) > 2) {
                sel.Text = "\n\n---\n\n\n";
            } else {
                sel.Text = "\n---\n\n\n";
            }
        } catch (e) {
            outputBar.Writeln("エラーが発生しました: " + e.message + (e.stack ? "\n" + e.stack : ""));
            sel.Text = "<処理中にエラー発生>";
        } finally {
            ShowTip("", meShowTipHide);
        }
    }

    function callApiViaBridge(apiKey, promptText, isTemplate) {
        const useHistory = historySize > 0 && !isTemplate;
        const historyData = useHistory ? getHistoryData() : null;
        const instruction = historyData?.instruction ?? buildCustomInstructionText();
        const exchange = provider.createExchange({
            apiKey, promptText, instruction, history: useHistory ? trimHistory(getHistoryItems(historyData)) : [],
        });
        const result = streamViaBridge(wsh, bridgeExe, sel, exchange);
        if (!result) return;

        const { responseAll, elapsedSec } = result;
        const { summary, history } = exchange.finish(responseAll);
        summary.push(`[所要時間] ${elapsedSec} sec`);
        sel.Text = (responseAll.endsWith("\n") ? "\n" : "\n\n") + summary.join(" ");

        if (useHistory && history) {
            saveHistory(history, instruction);
        }
    }

    function getHistoryData() {
        return doc.Tag.exists(HISTORY_TAG) ? JSON.parse(doc.Tag[HISTORY_TAG]) : null;
    }

    function getHistoryItems(data) {
        // 旧 GPT 版にはメッセージ配列のみを保存した形式もある。
        if (provider.historyField === "messages" && Array.isArray(data)) return data;
        return data?.[provider.historyField] ?? [];
    }

    function trimHistory(items) {
        const history = items.slice(-historySize * 2);
        while (history.length >= 2 && roughTokenize(history.map(provider.historyText).join("\n")) > maxHistoryToken) {
            history.splice(0, 2);
        }
        return history;
    }

    function saveHistory(items, instruction) {
        doc.Tag[HISTORY_TAG] = JSON.stringify({ instruction, [provider.historyField]: trimHistory(items) });
    }

    function buildCustomInstructionText() {
        const customInstruction = (getTemporaryCustomInstruction() || DEFAULT_CUSTOM_INSTRUCTION).trim();
        return baseCustomInstruction().trim() + (customInstruction ? "\n" + customInstruction : "");
    }

    function createContextMenu(selectionIsEmpty) {
        const menu = CreatePopupMenu();
        menu.Add("※注意※ プライバシー・機密情報を送信しないこと", INVALID_MENU);
        menu.Add("", 0, meMenuSeparator);

        let t = selectionIsEmpty ? "アクティブ行の内容で相談 (&A)" : "選択範囲の内容で相談 (&A)";
        menu.Add(t, EXECUTE_AI);

        if (historySize <= 0) {
            menu.Add("├ 会話履歴をクリア (履歴が無効になっています)", RESET_HISTORY, meMenuGrayed);
        } else if (doc.Tag.exists(HISTORY_TAG)) {
            const turn = getHistoryItems(getHistoryData()).length / 2;
            menu.Add("├ 会話履歴をクリア (現在の会話数: " + turn + ") (&C)", RESET_HISTORY);
        } else {
            menu.Add("├ 会話履歴をクリア (現在の会話数: 0) (&C)", RESET_HISTORY, meMenuGrayed);
        }
        menu.Add("└ カスタムインストラクションを変更 (&I)", SET_CUSTOM_INSTRUCTION);
        menu.Add("ローマ字⇒日本語 変換 (&R)", ROMAN_ALPHABET_IME);

        const ITEMS_MAX = 99;
        if (PROMPT_TEMPLATE.length > ITEMS_MAX - TEMPLATE_PROMPT_THRESHOLD) {
            throw new Error("プロンプトテンプレートの数が多すぎます。");
        }

        if (PROMPT_TEMPLATE.length > 0) {
            const subMenu = CreatePopupMenu();
            let previousMenuString = "";
            for (let i = 0; i < PROMPT_TEMPLATE.length; i++) {
                let accelerationKey = "";
                if (i === 9) accelerationKey = " (&0)";
                else if (i < 10) accelerationKey = " (&" + (i + 1) + ")";

                const menuNum = TEMPLATE_PROMPT_THRESHOLD + i;
                if (PROMPT_TEMPLATE[i].submenu) {
                    const subMenuList = PROMPT_TEMPLATE[i].submenu;
                    if (subMenuList.length > ITEMS_MAX) {
                        throw new Error("プロンプトテンプレート (サブメニュー) の数が多すぎます。");
                    }
                    const subSubMenu = CreatePopupMenu();
                    const subMenuPrefix = String(menuNum);
                    for (let j = 0; j < subMenuList.length; j++) {
                        let subAccelerationKey = "";
                        if (j === 9) subAccelerationKey = " (&0)";
                        else if (j < 10) subAccelerationKey = " (&" + (j + 1) + ")";

                        const subMenuNum = Number(subMenuPrefix + (j < 10 ? "0" + j : String(j)));
                        subSubMenu.Add(subMenuList[j].title + subAccelerationKey, subMenuNum);
                        if (subMenuNum === Number(doc.tag[PREVIOUS_TEMPLATE_PROMPT_TAG])) {
                            previousMenuString = subMenuList[j].title;
                        }
                    }
                    subMenu.AddPopup(PROMPT_TEMPLATE[i].submenu_title + accelerationKey, subSubMenu);
                } else {
                    subMenu.Add(PROMPT_TEMPLATE[i].title + accelerationKey, menuNum);
                }
            }

            t = selectionIsEmpty ? "プロンプト テンプレート (対象: アクティブ行) (&T)" : "プロンプト テンプレート (対象: 選択範囲) (&T)";
            menu.AddPopup(t, subMenu);

            t = "└ 直前に実行したプロンプト テンプレートを再実行 (&R)";
            if (doc.Tag.exists(PREVIOUS_TEMPLATE_PROMPT_TAG)) {
                menu.Add(t, REEXECUTE_LAST_TEMPLATE_PROMPT);
                menu.Add(`    (直前実行: ${previousMenuString})`, REEXECUTE_LAST_TEMPLATE_PROMPT);
            } else {
                menu.Add(t, REEXECUTE_LAST_TEMPLATE_PROMPT, meMenuGrayed);
            }
        }

        return menu;
    }

    function configureTemporaryCustomInstruction() {
        const tempCustomInstruction = getTemporaryCustomInstruction();
        const prompt = Prompt("カスタムインストラクションを変更 ※変更すると会話履歴がリセットされます", tempCustomInstruction || DEFAULT_CUSTOM_INSTRUCTION);
        if (prompt !== null) {
            if (prompt === DEFAULT_CUSTOM_INSTRUCTION) {
                setTemporaryCustomInstruction("");
            } else if (prompt === "" && Confirm("カスタムインストラクションをデフォルトに戻しますか？")) {
                setTemporaryCustomInstruction("");
            } else if (prompt !== tempCustomInstruction) {
                setTemporaryCustomInstruction(prompt);
            }
        }
        if (tempCustomInstruction !== getTemporaryCustomInstruction()) {
            resetTag();
        }
    }

    function resetTag() {
        if (doc.Tag.exists(HISTORY_TAG)) {
            doc.Tag.remove(HISTORY_TAG);
        }
    }

    function getTemporaryCustomInstruction() {
        return doc.Tag.exists(TEMPORARY_CUSTOM_INSTRUCTION_TAG) ? doc.Tag[TEMPORARY_CUSTOM_INSTRUCTION_TAG] : "";
    }

    function setTemporaryCustomInstruction(val) {
        if (val) {
            doc.Tag[TEMPORARY_CUSTOM_INSTRUCTION_TAG] = val;
        } else if (doc.Tag.exists(TEMPORARY_CUSTOM_INSTRUCTION_TAG)) {
            doc.Tag.remove(TEMPORARY_CUSTOM_INSTRUCTION_TAG);
        }
    }

    function getEnvVar(name) {
        if (typeof shell !== "undefined" && typeof shell.getEnv === "function") {
            return shell.getEnv(name);
        }
        return wsh.Environment("Process")(name) || "";
    }
}

function streamViaBridge(wsh, bridgeExe, sel, exchange) {
    // 起動したプロセスの標準出力から、確保済みのポートと認証トークンを受け取る。
    const bridge = wsh.Exec(`"${bridgeExe}" -port 0`);
    let session;
    try {
        session = JSON.parse(bridge.StdOut.ReadLine());
    } catch (e) {
        throw new Error("mery-http-bridge.exe の起動情報を取得できませんでした。 " + e.message);
    }
    if (!session || !Number.isInteger(session.port) || session.port < 1 || session.port > 65535
        || typeof session.token !== "string" || !/^[0-9a-f]{64}$/.test(session.token) || bridge.Status !== 0) {
        throw new Error("mery-http-bridge.exe の起動情報が無効です。");
    }
    const baseUrl = `http://127.0.0.1:${session.port}`;
    const xhr = new ActiveXObject("Msxml2.ServerXMLHTTP.6.0");
    xhr.setProxy(1); // SXH_PROXY_SET_DIRECT
    xhr.setTimeouts(3000, 3000, 10000, 15000);

    xhr.open("POST", `${baseUrl}/start`, false);
    xhr.setRequestHeader("X-Bridge-Token", session.token);
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.send(JSON.stringify(exchange.request));
    if (xhr.status !== 200) {
        throw new Error(`ブリッジのリクエスト開始に失敗しました。 HTTP ${xhr.status}`);
    }

    const apiCallStartTime = Date.now();
    let responseAll = "";
    let shiftPressCount = 0;

    // ポーリングループ
    while (true) {
        // Shift キー長押し検知 (約 0.6 秒以上で中断)
        if (typeof shell !== "undefined" && shell.GetKeyState(VIRTUAL_KEY_CODE_SHIFT) < 0) {
            shiftPressCount++;
            if (shiftPressCount > 20) {
                try {
                    xhr.open("POST", `${baseUrl}/abort`, false);
                    xhr.setRequestHeader("X-Bridge-Token", session.token);
                    xhr.send();
                } catch (_) {}
                sel.Text = "<処理を中止>";
                return null;
            }
        } else {
            shiftPressCount = 0;
        }

        xhr.open("GET", `${baseUrl}/poll?t=${Date.now()}`, false);
        xhr.setRequestHeader("X-Bridge-Token", session.token);
        xhr.send();

        if (xhr.status !== 200) {
            throw new Error(`ブリッジ通信エラー: HTTP ${xhr.status}`);
        }

        const res = JSON.parse(xhr.responseText);

        let inputText = "";
        for (const line of res.lines) {
            inputText += exchange.pushLine(line);
        }
        if (inputText) {
            sel.Text = inputText;
            responseAll += inputText;
        }

        if (res.error) throw new Error(res.error);
        if (res.done) break;
        Sleep(POLL_INTERVAL);
    }

    return { responseAll, elapsedSec: ((Date.now() - apiCallStartTime) / 1000).toFixed(1) };
}

function roughTokenize(text) {
    return text
        .split(/[\s\-_]+/)
        .map(w => /^[a-zA-Z]+$|^[0-9]+$/.test(w) ? Math.ceil(w.length / 4) : w.length)
        .reduce((a, b) => a + b, 0);
}

function getLocalIsoDateTimeString() {
    const now = new Date();
    const pad = num => (num < 10 ? "0" : "") + num;
    const offsetMinutes = now.getTimezoneOffset();
    const offsetSign = offsetMinutes <= 0 ? "+" : "-";
    const absOffsetHours = pad(Math.floor(Math.abs(offsetMinutes) / 60));
    const absOffsetMinutes = pad(Math.abs(offsetMinutes) % 60);
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}${offsetSign}${absOffsetHours}:${absOffsetMinutes}`;
}

function baseCustomInstruction() {
    const language = LANGUAGE.trim();
    return "The current date and time for this user is " + getLocalIsoDateTimeString() + ". You cannot know for sure what happens after the knowledge cut-off date.\n"
        + (language ? "Respond in " + language + "\n" : "")
        + "Do not hallucinate.\n"
        + "**Start with the main point of the question without explaining or declaring your writing style or tone.**\n"
        + "**At the end of your answer, avoid adding formulaic phrases that prompt the next question or unrelated conversation that is not directly related to your answer.**\n";
}
