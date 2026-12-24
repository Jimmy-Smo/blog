---
title: "Spring MVC + Ajax 上傳文件失敗：jQuery 1.4 還不認 contentType: false"
description: "jQuery 1.4 的 $.ajax 不支持 contentType: false，導致 multipart 請求頭非法；記錄一次用 Fiddler 和 Postman 比對報文的排查過程。"
date: 2021-07-29
updated: 2026-09-05
topic: engineering
tags:
  - java
status: archived
draft: false
---

第一次寫文件上傳，工程裡也沒有現成代碼可以抄。按網上教程寫完，跑起來不是 500 就是 400。500 時後臺拋的是：

`org.springframework.web.multipart.MultipartException: The current request is not a multipart request`

## 先說結論

網上那套 `contentType: false` 的 Ajax 寫法，要 jQuery 1.6 才認。工程用的是 1.4，瀏覽器發出去的 `Content-Type` 變成了 `false,multipart/form-data;boundary=...`，這是非法 token。Spring 用 `startsWith("multipart/")` 判斷，當然過不去。

Postman 用 form-data 能打到 Controller，說明後臺沒問題。Fiddler 一對比，差的就是請求頭。

## 網上的標準寫法

前端把 form 放進 `FormData`，Ajax 這樣寫：

```html
<script type="text/javascript">
    $(function () {
        $("input[type='button']").click(function () {
            var formData = new FormData($("#upForm")[0]);
            $.ajax({
                type: "post",
                url: "${pageContext.request.contextPath}/upfile/upload",
                data: formData,
                cache: false,
                processData: false,
                contentType: false,
                success: function (data) {
                    alert(data);
                },
                error: function (response) {
                    console.log(response);
                    alert("上傳失敗");
                }
            });
        });
    });
</script>
<body>
    <form id="upForm" method="post" enctype="multipart/form-data">
        用戶名：<input type="text" name="userName" id="userName" /><br/>
        密碼：<input type="password" name="pwd" id="pwd" /><br/>
        <input type="file" name="image"><br/>
        <input type="button" value="提交" />
    </form>
</body>
```

Spring MVC 這邊配 Commons 的上傳解析器：

```xml
<bean id="multipartResolver" class="org.springframework.web.multipart.commons.CommonsMultipartResolver">
   <property name="defaultEncoding">
      <value>UTF-8</value>
   </property>
   <property name="maxUploadSize">
      <value>32505856</value><!-- 31 * 1024 * 1024 -->
   </property>
   <property name="maxInMemorySize">
      <value>4096</value>
   </property>
</bean>
```

Controller：

```java
@Controller
@RequestMapping("/upfile")
public class UpFileController {
    @RequestMapping("/upload")
    @ResponseBody
    public String getMsg(UserTest user, @RequestParam("image") CommonsMultipartFile file){
        System.out.println(user.getUserName());
        System.out.println(file.getOriginalFilename());
        return "接收成功";
    }
}
```

換了好幾篇博文，寫法都差不多。我這邊跑完還是 500，或者參數對不上變成 400。把 Controller 收成只收文件，就一直停在 500。

## 用 Postman 和 Fiddler 找差異

請教同事之後，先用 Postman 打了一槍：Body 選 form-data，填 key、選文件，請求進了 Controller。後臺邏輯沒問題。

再用 Fiddler 對比成功和失敗兩次請求。方法、路徑、協議版本一樣。Headers 裡差在 `Content-Type`：Ajax 發出去的是 `false,multipart/form-data;boundary=...`，Postman 成功的是正常的 `multipart/form-data;boundary=...`。Body 裡文件那一段的 `Content-Type`，成功的是 `text/x-java-source`，失敗的是 `application/octet-stream`。

![Fiddler 裡成功請求的報文](https://img.jimmy42x.com/images/2026/09/java/springmvc-ajax-file-upload-failure/fiddler-successful-request.f5d495a2.webp)

差異找到了，接下來就想讓 Ajax 發出去的報文跟成功的一致。`FormData` 沒有設置 Content-Type 的地方。把 `contentType: false` 改成 `multipart/form-data`，報文還是對不上。又回頭改後臺參數，希望它能把這份非法報文解析掉，當然還是失敗。當時沒好好看異常那一行：Spring 判斷 Content-Type 用的是 `startsWith`。

後來把 Postman 裡文件那段的 Content-Type 也改成 `application/octet-stream`，Postman 照樣成功。再比一次，還是 Headers 裡那句 `false,multipart/form-data;...`。這才去看 Spring 拋異常的地方：

```java
    private void assertIsMultipartRequest(HttpServletRequest request) {
        String contentType = request.getContentType();
        if (contentType == null || !contentType.toLowerCase().startsWith("multipart/")) {
            throw new MultipartException("The current request is not a multipart request");
        }
    }
```

報文必須是 `multipart` 開頭。Ajax 把字面量 `false` 拼進了頭裡，自然過不去。

## jQuery 文檔裡寫著版本

jQuery 的 [`$.ajax`](https://api.jquery.com/jquery.ajax/) 文檔寫得很清楚：

```plaintext
contentType (default: 'application/x-www-form-urlencoded; charset=UTF-8')
Type: Boolean or String
When sending data to the server, use this content type. Default is "application/x-www-form-urlencoded; charset=UTF-8", which is fine for most cases.
If you explicitly pass in a content-type to $.ajax(), then it is always sent to the server (even if no data is sent).
As of jQuery 1.6 you can pass false to tell jQuery to not set any content type header.
```

要 1.6 及以上。工程用的是 1.4。換一份高版本 jQuery 過來，請求頭就變成正常的 `multipart/form-data;boundary=...` 了。

`false` 這個字符本身也不合法。Spring 在 `MediaType.checkToken` 裡會按 RFC 2616 第 2.2 節掃 token，碰到非法字符直接拋：

```java
    private void checkToken(String s) {
        for (int i=0; i < s.length(); i++ ) {
            char ch = s.charAt(i);
            if (!TOKEN.get(ch)) {
                throw new IllegalArgumentException("Invalid token character '" + ch + "' in token \"" + s + "\"");
            }
        }
    }
```

![MDN 上的 Content-Type 說明](https://img.jimmy42x.com/images/2026/09/java/springmvc-ajax-file-upload-failure/mdn-content-type-header.bdbc1af0.webp)

## 這次排障留下的幾條

先換一種調用方式。一開始就用 Postman，能先確認後臺是對的。

抄代碼時核對版本。瀏覽器、jQuery、Spring 和教程不是同一代，寫法看起來一樣，行為不一樣。

看框架拋錯的那一行。網上都說是 `multipart/form-data` 的問題，我一開始以為頭裡只要包含這串字就行。

看官方 API，不要只搜「Ajax 上傳文件」。`contentType: false` 這個參數是後來才加的，教程很少寫版本。

`Content-Type` 的 token 字符集是有規定的，`false` 這種拼進去就是非法頭。MDN：[Content-Type](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Content-Type)。

## 參考資料

- jQuery `$.ajax`：<https://api.jquery.com/jquery.ajax/>
- MDN Content-Type：<https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Content-Type>
- 2021 年原文：<https://www.cnblogs.com/Jimmy-cnblog/p/15074546.html>
