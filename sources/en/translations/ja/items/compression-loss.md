---
source_hash: 517bef4e09767cc8
item: compression-loss
title: 分詞構文を展開する際の論理的な慎重さの維持
status: draft
---

### 分詞構文を展開する際の論理的な慎重さの維持

| 圧縮された節 | 時間的前後関係（妥当） | 因果関係の主張（**不当**） |
|---|---|---|
| ***Having read** the report, she resigned.* | *She resigned **after reading** the report.* | *She resigned **because of** the report.* |
| ***Having reviewed** the data, they delayed the vote.* | ***After** reviewing the data, they delayed the vote.* | *The data **caused** the delay.* |

[!COMPARE] 完了分詞構文（`having + V3`）が保証するのは**順序**（A が B より先に起きたこと）だけであり、因果関係は明示していません。

[!WARNING] 正確な編集や要約を行う際は、原文が因果関係を明言していない限り、時間的な先行関係を `because of` に変えてしまわないでください。

[!TIP] 確認問題：*Having heard the forecast, we cancelled the trip.* を時間的な順序のみを保って展開してください。答え：**After hearing the forecast, we cancelled the trip.**

## 出典

- [Council of Europe — CEFR Companion Volume (C2 descriptors)](https://www.coe.int/en/web/common-european-framework-reference-languages) — C2 レベルにおける高密度に圧縮された統語構造を、根拠のない因果推論を交えずに正確に展開する技術
- [Cambridge English Grammar Profile — Perfect participle clauses (C2)](https://www.englishprofile.org/english-grammar-profile) — having + 過去分詞の節を、因果関係を過剰に主張せずに明示的な時間順序へ展開する用法
- [Cambridge Dictionary Grammar — Participle clauses](https://dictionary.cambridge.org/grammar/british-grammar/) — 完了分詞の意味論および時間と原因の区別に関する解説
