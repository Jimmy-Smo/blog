---
title: 一條日曆觸發器如何讓整臺 Mac 收不到通知
description: usernoted 長期佔滿一個核、同時所有 App 的通知全部消失，根因是第三方日曆寫進系統通知庫的重複觸發器釘死了年份。記錄抓棧定位、雙層 bplist 解碼和清理過程，並附一個兩天後出現在同一臺機器上、根因模式相同的 dasd 案例。
date: 2026-09-18
updated: 2026-09-20
topic: engineering
tags: []
status: versioned
draft: false
---

活動監視器裡 `usernoted` 穩定佔著 96% 的 CPU，風扇不停，電量掉得比平時快，電源偏好裡還寫著「程序正在阻止系統睡眠」。更奇怪的是這臺機器已經大半天沒彈出過任何通知：不是某個 App 的通知不見了，是全部，連短信和日曆提醒一起沒了。

重啟解決了三分鐘。新進程起來不到一分鐘，CPU 又回到 96%。

## 先說結論

- CPU 滿載和收不到通知是同一個故障的兩張臉。`usernoted` 在一條串行隊列上處理通知，一條算不出下次觸發時間的記錄卡在隊頭，後面所有 App 的通知都發不出去。
- 病根是第三方日曆 App 寫進系統通知庫的重複觸發器：日期分量裡釘死了年份，同時又把 repeats 標成 true。這類記錄存在系統庫裡，卸載 App 不會清掉，重啟更不會。
- 定位靠 `sample` 抓棧，不靠猜「哪個 App 在刷通知」。方向反了就一步都走不下去。

## 症狀比看上去更統一

面對這種情況，最自然的假設是兩個獨立故障：某個進程失控吃 CPU，另外通知設置可能被誤關。於是先去翻系統設置的通知開關，再逐個 App 排查，結果什麼都查不出來。

真正的線索是這兩件事必須一起解釋。`usernoted` 是 macOS 的通知中心守護進程，所有 App 的本地通知請求最終都由它排期和投遞。如果它忙到沒空幹活，表現恰恰不是「通知變慢」，而是通知徹底不動。這個方向一旦想通，問題就從「誰在刷通知」變成了「它到底卡在哪一行代碼上」，而後者是可以直接測量的。

## 棧裡寫著答案

`sample` 是 macOS 自帶的採樣器，對著 PID 採幾秒就能給出按調用棧聚合的熱點，不需要符號表也不需要停進程：

```bash
sample $(pgrep -x usernoted) 3 -f /tmp/usernoted.sample
```

結果裡有價值的是兩行。一行是隊列名：

```text
Thread_13238   DispatchQueue_32: usernoted_server  (serial)
```

另一行是棧頂附近的調用：

```text
-[UNNotificationTrigger nextTriggerDateAfterLastTriggerDate:withRequestedDate:]
  -[UNCalendarNotificationTrigger nextTriggerDateAfterDate:withRequestedDate:]
    _NSSwiftCalendar.nextDate(after:matching:options:)
      Calendar._enumerateDatesStep(...)
```

`UNCalendarNotificationTrigger` 是通知框架裡按日曆時間觸發的觸發器，給它一組日期分量（月、日、時、分等），它負責算出下一次該在什麼時候響。棧說明這個計算就是熱點。

而 `serial` 這個詞把第二個症狀也解釋掉了。串行隊列一次只跑一個任務，隊頭阻塞會傳染給後面所有人。所以不是通知丟了，是全部排在這條算不完的記錄後面出不來。「阻止系統睡眠」同理，是進程持續滿載的副作用，不是它主動申請了什麼。

## 通知庫裡存的是兩層歸檔

待觸發的通知記錄存在一個 SQLite 庫裡，路徑是 `~/Library/Group Containers/group.com.apple.usernoted/db2/db`。

讀它有個前提：`usernoted` 常駐持有這個庫並開著 WAL（預寫日誌，新寫入先進 `db-wal` 再合併回主庫）。所以要用 `mode=ro` 打開，而不是 `immutable=1`。後者會讓 SQLite 假定文件不再變化從而跳過 WAL，讀到的是上一個檢查點的舊內容，排查時看到的和進程正在處理的對不上。

```bash
sqlite3 "file:$HOME/Library/Group Containers/group.com.apple.usernoted/db2/db?mode=ro" \
  "SELECT a.identifier, COUNT(*) FROM record r JOIN app a ON a.app_id=r.app_id GROUP BY 1 ORDER BY 2 DESC;"
```

麻煩在於 `record.data` 不是可讀字段，而是一段二進制 plist。把它解開之後，日期分量又藏在 `req.trig.datc` 裡，那是**套在裡面的第二層歸檔**，格式是 `NSKeyedArchiver` 輸出的扁平對象數組，字段之間靠 UID 互相指。也就是說要解兩次 plist，第二次還要自己跟著 UID 跳轉才能讀出日曆標識符。

解碼要跑一個小腳本。不帶參數時按 App 統計記錄數，帶上 bundle id 時把該 App 的日曆觸發器全部解成一張表。

## 十二條清明節

解出來的表裡，某個日曆 App 佔了 47 條記錄，其中十二條標題都是「清明節」：

```text
   rec title       cal            y   m   d    rep
 19445 清明節       gregorian   2026   4   5   True
 19440 清明節       gregorian   2027   4   5   True
 19465 清明節       gregorian   2028   4   4   True
 ...
 19482 清明節       gregorian   2036   4   4   True
```

同一個節日為什麼要寫十二條，而不是一條「每年 4 月 5 日」？因為清明是節氣，不是固定日期。它由太陽到達黃經 15 度的時刻決定，落在公曆上每年在 4 月 4 日和 4 月 5 日之間漂移。日曆觸發器的日期分量表達不了這種規則，開發者只能為每一年單獨寫一條。

問題出在這些記錄同時帶著 `repeats: true`。重複觸發器的語義是「求下一次匹配」，而分量裡一旦釘死了 `year`，符合條件的時間點就只剩唯一一個。這兩種語義放在一起是自相矛盾的，而矛盾在那個時間點過去之後就會變成事實：表裡 2026 年 4 月 5 日那兩條，在排查當天（2026 年 9 月）早已過期，永遠不會再有「下一次」。

值得留意的是這類 bug 的觸發條件帶時間性。App 裝好的頭幾個月一切正常，直到硬編碼的第一個日期過去，故障才出現，這讓人很難把它和任何一次安裝或升級關聯起來。

## 一個被測量推翻的假設

看到棧裡的 `Calendar._enumerateDatesStep`，很容易得出一個解釋：`nextDate(after:matching:)` 的實現是向前逐日枚舉，遇到永遠匹配不上的條件就會一直枚舉下去，CPU 就是這麼燒掉的。

這個解釋聽起來完全合理，而它是錯的。直接測一下就知道：

```javascript
ObjC.import('Foundation');
var c = $.NSDateComponents.alloc.init;
c.year = 2026; c.month = 4; c.day = 5; c.hour = 10;
var cal = $.NSCalendar.alloc.initWithCalendarIdentifier($.NSCalendarIdentifierGregorian);
var t0 = $.NSDate.date;
var r = cal.nextDateAfterDateMatchingComponentsOptions($.NSDate.date, c, $.NSCalendarMatchStrictly);
console.log((r.js ? r.js : "(nil)") + "  elapsed=" + $.NSDate.date.timeIntervalSinceDate(t0));
```

用 `osascript -l JavaScript` 跑，過期年份那條在 0.001 秒內返回 nil。Foundation 處理得很乾淨，沒有任何枚舉爆炸。順帶測了農曆那幾條（除夕是農曆十二月三十，而臘月為小月的年份根本沒有三十），最慢的一條也只要 0.004 秒，並且正確跳到了下一個存在三十的年份。

所以沒有任何一次計算是慢的，96% 的 CPU 來自**反覆重算**。合理的推斷是：`usernoted` 為一條重複觸發器拿到 nil，既無法安排下次又不能把它當作已完成，於是立刻重新排期，再次得到 nil。單次計算越快，空轉的頻率反而越高。

這個推斷沒有被直接證實，我沒有去反彙編 `usernoted` 確認循環的位置。被證實的是另外兩件事：熱點在這個調用上，以及刪掉這些記錄之後故障消失。

## 清理

先說兩條會浪費時間的路。重啟沒用，因為記錄在庫裡，開機重排就重新踩雷（實測新進程十二秒回到滿載）。卸載 App 也沒用，macOS 不會主動清理已刪除 App 的孤兒通知記錄，卸載完 47 條一條不少。

真正的清理只要一行，因為 `app` 表上帶著 Apple 自己寫的級聯觸發器：

```sql
CREATE TRIGGER app_deleted AFTER DELETE ON app
BEGIN
    DELETE FROM record WHERE app_id=old.app_id;
    DELETE FROM requests WHERE app_id=old.app_id;
    DELETE FROM delivered WHERE app_id=old.app_id;
    DELETE FROM displayed WHERE app_id=old.app_id;
    DELETE FROM snoozed WHERE app_id=old.app_id;
    DELETE FROM categories WHERE app_id=old.app_id;
END;
```

刪掉 `app` 裡的那一行，六張關聯表自動清空，不需要逐表手術。

改帶 WAL 的活庫之前要讓持有它的進程停下來，而這裡有個攔路的地方：`usernoted` 由 launchd 託管，正常做法是 `launchctl bootout`，但在開著 SIP（系統完整性保護）的機器上這條命令會直接失敗：

```text
Boot-out failed: 150: Operation not permitted while System Integrity Protection is engaged
```

可行的替代是先用信號凍結進程再改庫，改完殺掉，靠服務自身的 KeepAlive 拉起一個乾淨實例（補記：第二例裡發現 `launchctl disable` 並不被 SIP 攔截，這裡其實也可以先 disable 再動手，見「同一個模式的第二例」）：

```bash
# 動手前先把 db、db-shm、db-wal 三個文件一起備份
PID=$(pgrep -x usernoted)
kill -STOP "$PID"
sqlite3 "$HOME/Library/Group Containers/group.com.apple.usernoted/db2/db" \
  "DELETE FROM app WHERE app_id=<目標 id>;"
kill -KILL "$PID"
```

新進程起來後 CPU 從 96% 掉到 0.0%，進程狀態是休眠而不是運行，`pmset -g assertions` 裡那條睡眠斷言消失，發一條測試通知能正常彈出。被同一條隊列拖住的 `donotdisturbd` 和 `NotificationCenter`（分別佔著 15% 和 10%）也一起歸零，這反過來印證了隊頭阻塞的判斷。

清理之後 `usernoted` 會為同一個 bundle id 新建一個空的登記行，`app_id` 和原來不同，名下零條記錄。它不帶任何觸發器，可以不管。

## 怎麼排查

如果你遇到的是同一類症狀，順序大致是這樣：

1. 用 `sample <pid> 3` 抓棧，先確認熱點函數和所在隊列。隊列是不是 serial 決定了故障會不會擴散到其他 App。
2. 棧裡出現 `UNCalendarNotificationTrigger` 或 `Calendar.nextDate` 就往通知庫裡查，用 `mode=ro` 打開，別用 `immutable=1`。
3. 解 `record.data` 時記得是兩層 plist，日期分量在內層的 `NSKeyedArchiver` 歸檔裡。
4. 重點看 `repeats` 為 true 且日期分量裡帶 `year` 的記錄，尤其是年份已經過去的。
5. 動手前備份 `db`、`db-shm`、`db-wal` 三個文件，清理時刪 `app` 表一行讓級聯觸發器收尾。

給寫 App 的人的版本只有一句：需要按年硬編碼日期的節日（節氣、農曆節日、復活節這類），觸發器一定要把 repeats 關掉，否則它會在你硬編碼的第一個日期過去之後變成一顆定時炸彈，而且炸的是整個系統的通知投遞，不只是你自己的 App。

## 同一個模式的第二例

寫完上面這些的兩天後，同一臺機器上換了個守護進程重演了一遍。這次是 `dasd`，穩定 100% CPU，同樣重啟無效。

`dasd` 是 macOS 的後臺任務調度器，系統裡所有「等空閒、等插電、等網絡好再跑」的任務都由它排期和打分。它自己不幹活，所以滿載只可能意味著有客戶端在刷它。抓十秒實時日誌按活動名聚合就能看出來是誰：

```bash
/usr/bin/log stream --predicate 'process == "dasd"' --style compact > /tmp/s.txt &
sleep 10; kill -INT $!
grep -oE '50[0-9]:com\.apple\.[a-zA-Z.]+' /tmp/s.txt | sort | uniq -c | sort -nr | head
```

```text
14660 501:com.apple.appstored.ArcadeResetPO
   66 501:com.apple.sirittsd.neuralCompiling
   66 501:com.apple.intelligenceflow.toolbox.update.fastpass
```

一個任務佔掉了全部調度活動的 99.5%，每秒約 1400 次。日誌裡它的調度窗口長這樣：

```text
Submitted <_DASActivity: "501:com.apple.appstored.ArcadeResetPO", Utility, 60s,
  [9/20/26, 12:00:00 AM - 9/20/26, 12:00:00 AM]>
Running ... immediately on submission
STARTED ... PID: 1292
Completed 501:com.apple.appstored.ArcadeResetPO
```

窗口寬度為零，而且排查當天早已過了零點，dasd 據此判定「立即執行」。對 `appstoreagent` 同樣抓一段實時流，循環的每一輪都被完整打印出來，一輪約十一毫秒：

```text
Calling launch handler for com.apple.appstored.ArcadeResetPO
[ArcadePayoutReset] Handling activity wakeup
[ArcadePayout]      Payout metrics reset with current payout reset time: 2026-09-20 00:00:00+0800
[ArcadePayoutReset] Completed activity
[ArcadePayoutReset] Reset with reason: Rescheduling
[ArcadePayoutReset] Using new date: 2026-09-20 00:00:00+0800 with reason: Rescheduling
[ArcadePayoutReset] Activity not scheduled; submitting request
```

關鍵是最後兩行的對照。`current payout reset time` 是剛剛觸發的那個舊日期，`Using new date` 是重排算出來的新日期，兩者是同一個值。這個任務的語義是每天本地午夜重置一次分成計數，重排時該寫明天的午夜，它寫的是今天的。**Apple 自己的日誌把 bug 打印在了明面上**，這一層不需要推斷。

順帶否掉一個我自己提出的解釋。看到日誌裡的 `+0800`，很容易懷疑這是算「一天的開始」時時區基準不一致導致的，那樣 bug 就只命中特定偏移的地區，也就解釋了它為什麼沒被大規模報道。換算一遍就能推翻：洛杉磯當時是 9 月 19 日 20:40，`startOfDay(now)` 是 9 月 19 日零點 PDT，同樣已經過去二十小時。「今天的本地午夜」在任何時區都是過去時刻，所以這個猜測不成立，而它原本要解釋的那個疑問，本文也就沒有答案。

`~/Library/Preferences/com.apple.appstored.plist` 裡存著同一個值，和日誌逐秒吻合：

```text
ArcadePayoutResetDate   = 2026-09-19 16:00:00 +0000
ArcadeSubscriptionState = "Paid"
```

這裡有第二個值得記下來的錯誤，而且這次是我犯的。把這個字段改到一個月之後，dasd 立刻從滿載掉到 0.13%，十秒日誌裡該活動出現零次，連帶被拖住的 `launchd` 和 `PerfPowerServices` 也一起歸零，看上去乾淨利落。四十六分鐘後循環回來了。再測一次才看清：`appstored` 每次重新推算都會把這個字段蓋回去，寫入後幾秒就被覆蓋，而當初那次 CPU 歸零的真正原因是那段時間 `appstoreagent` 恰好沒有被拉起來。**plist 是緩存，不是源頭，改它從來沒有起過作用。**

這和上一例裡「一個被測量推翻的假設」是同一類錯誤，區別在於證偽的方式。上一例是主動去測一個聽起來合理的解釋，當場就翻了；這一例是只觀察了一次就下結論，靠時間才翻。一個「改完就好了」和一個「恰好安靜了一會兒」，在事發當時長得一模一樣，唯一能分開它們的是等一等再測第二次。

兩個案例的差別在載體和失敗形式。usernoted 把壞數據存在 SQLite 庫裡，算出來的「下一次」是 nil；appstored 每次都現算出一個已經過去的時刻，磁盤上那份只是緩存。**相同的是那個自相矛盾的組合：一個不會再發生的時間點，配上「求下一次」的語義。**單次計算都極快，所以空轉頻率都極高。

兩者也都扛得住重啟，但原因不同，而這個區別恰好決定了能不能動手。usernoted 是壞記錄躺在磁盤上，刪掉就沒了；appstored 是每次啟動都重新算出同一個壞值，磁盤上改什麼都會被蓋掉。

登出 App Store 賬號是我試的第二個辦法，也失敗了。`ArcadeSubscriptionState` 確實從 `Paid` 變成了 `Unsubscribed`，`ArcadePayoutIntervalStartDate` 這些字段也都刷新到了當前時刻，唯獨 `ArcadePayoutResetDate` 紋絲不動，循環照舊，二十秒燒二十點九五秒。訂閱狀態不是這個任務的閘門。

真正管用的辦法來自一個被我誤判了兩次的邊界。SIP 在這裡看起來同樣擋路，`launchctl kickstart` 和 `launchctl bootout` 對 `com.apple.appstoreagent` 都返回那個熟悉的 150，很容易讀成「這個 agent 停不下來」。但 `launchctl disable` 不在被擋的範圍裡：

```bash
launchctl disable gui/$(id -u)/com.apple.appstoreagent   # exit 0
killall appstoreagent                                     # 這之後 launchd 不再拉起它
launchctl enable gui/$(id -u)/com.apple.appstoreagent    # 恢復
```

**SIP 攔的是啟停 Apple 系統服務的運行實例，不攔把服務標記為禁用。**先 disable 再 killall，合起來就得到了 bootout 被拒絕的那個效果，而且禁用狀態寫在 launchd 的 override 數據庫裡，跨重啟保留。

這解釋了此前所有零碎的觀察。`appstoreagent` 會空閒退出，它一走循環就停，但 dasd 那邊的活動登記還在，過一陣按需把它拉起來，循環重啟，於是這臺機器的 dasd 呈現出「平均只佔 37% CPU」這種斷續的形態，也於是有了那 46 分鐘的假陽性。斷掉按需拉起，鏈條才真正斷開。

所以上一節給開發者的那句忠告，**Apple 自己在 appstored 裡也沒做到**。這類 bug 不是第三方 App 不夠仔細的產物，它只是「日期算術 + 重複語義」這個組合本身就容易寫錯。

## 本文沒有覆蓋的

空轉循環的確切位置沒有被證實。我只證明了熱點在 `nextTriggerDateAfterDate:` 這條調用上，以及刪除記錄後故障消失，中間「拿到 nil 後立刻重排」這一步是推斷，沒有反彙編驗證。

結論也只在一臺機器、一個系統版本上驗證過，沒有在其他 macOS 版本上覆現。`db2/db` 的表結構是 Apple 的內部實現，隨版本變動，文中的 SQL 在舊版或將來的版本上不保證適用。

直接修改系統數據庫不是 Apple 支持的操作。如果這個 App 還留在機器上，在系統設置裡關掉它的通知權限是更保守的做法，代價是該 App 從此不再發通知。

dasd 那例的取證結構和第一例正好相反。循環本身是直接觀察到的，`appstoreagent` 的日誌逐行打印了每一輪，這一層比第一例還硬；沒查清的是上游，也就是 `appstored` 為什麼把重排日期算成 `startOfDay(now)`。我沒有抓棧也沒有反彙編，觸發條件裡除了「有活躍的 Arcade 訂閱」之外還有什麼同樣不知道。這個缺口不小：如果條件真的只有訂閱這一條，那麼每一臺訂閱了 Arcade 的 Mac 都應該在燒一個核，而這顯然不符合現實，所以一定還有我沒找到的前提。

這一例只有繞法，沒有修復。截至 2026 年 9 月 20 日，macOS 27.0（26A428）是最新版本，`softwareupdate -l` 報告無可用更新，`appstored` 的排期邏輯依舊是壞的。禁用 `appstoreagent` 只是切斷了執行鏈，代價是 App Store 的下載和更新一併停掉，屬於拿功能換 CPU，不適合當成通用建議。

禁用狀態跨重啟保留這一點是按 `launchctl` 的設計推斷的，本文沒有實測。驗證方法是重啟後跑 `launchctl print-disabled gui/$(id -u) | grep appstore`。

兩例之間的「同一個模式」是我的歸納，不是從任何一方的實現裡讀出來的。它們共享的是可觀察的症狀，底層代碼是否真的以相似的方式出錯，本文沒有證據。

## 參考

以下內容均為本機實測，驗證日期 2026 年 9 月 18 日，系統為 Darwin 27.0.0：

- 守護進程 `/usr/sbin/usernoted`，由 `com.apple.usernoted` 這個 LaunchAgent 託管，開啟了 KeepAlive。
- 通知庫 `~/Library/Group Containers/group.com.apple.usernoted/db2/db`，SQLite + WAL，`app_deleted` 級聯觸發器的定義來自 `.schema app` 的輸出。
- SIP 下 `launchctl bootout` 返回錯誤碼 150。
- 涉及的 API：`UNCalendarNotificationTrigger`（UserNotifications 框架）、`Calendar.nextDate(after:matching:)`（Foundation）。

第二例為本機實測，驗證日期 2026 年 9 月 20 日，系統 Darwin 27.0.0 / 構建號 26A428：

- 守護進程 `/usr/libexec/dasd`（Duet Activity Scheduler），由 launchd 以 root 身份託管，服務名 `com.apple.dasd`。
- 客戶端 `appstoreagent`（AppStoreDaemon.framework），狀態文件 `~/Library/Preferences/com.apple.appstored.plist`。
- SIP 下 `launchctl kickstart -k` 和 `launchctl bootout` 對 `gui/<uid>/com.apple.appstoreagent` 均返回 150，但 `launchctl disable` 返回 0，禁用後 `launchctl print-disabled gui/<uid>` 可見該服務標記為 `disabled`。
- 禁用並 killall 之後的實測：dasd 二十秒消耗 0.04 秒 CPU，六分鐘後複測為 0.00 秒，十二秒日誌從 50862 行降到 222 行，`ArcadeResetPO` 出現零次。
- 判斷進程是否真的恢復要用 `ps -p <pid> -o time=` 前後差分。`ps` 的 `%CPU` 是衰減平均值，在已運行一天以上的進程上滯後嚴重，空轉停止後它仍會顯示接近滿載。
- `log show --predicate ... --last <窗口>` 在這臺機器上給出過前後不一致的計數（`--last 30s` 與 `--last 1m` 相隔數分鐘查詢，逐項統計幾乎完全相同），且單次耗時超過 60 秒，所以正文用的是短時 `log stream` 落盤再聚合。
