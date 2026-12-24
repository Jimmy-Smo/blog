---
title: SOAP 報文參數順序寫反，服務端拿到的是 null
description: SOAP 報文裡參數順序寫反導致服務端拿到 null，從 CXF 源碼追到 XSD xsd:sequence 的順序約束。
date: 2021-09-06
updated: 2026-09-05
topic: engineering
tags:
  - java
  - webservice
status: archived
draft: false
---

對接方調一個 WebService 接口，進來了，打印出來的兩個參數都是空。把報文要過來，改了命名空間，再把兩個參數的順序調正，就通了。對方問：這兩個參數為什麼一定要按順序？當時只能說不按順序就會出問題。後來打斷點看了 CXF 怎麼解析 SOAP。

![xsd:sequence 規定子元素只能按聲明順序出現](https://img.jimmy42x.com/images/2026/09/java/soap-wsdl-parameter-order/xsd-sequence-cover.4ba97d84.webp)

## 先說結論

這個接口是 Dubbo 的 WebService 協議，底層委託給 CXF。WSDL 用 XSD 的 `xsd:sequence` 聲明入參，子元素必須按聲明順序出現。對方把 `arg0` 和 `arg1` 寫反了，CXF 對不上名字就把當前參數填成 `null`，真正的 `arg0` 被跳過去。

當時用的是 `cxf-api` 2.6.1。

## CXF 怎麼把 SOAP 參數讀進來

Dubbo 的 WS 協議也是交給 CXF 的 `ServletController` 處理。參數是在 `org.apache.cxf.interceptor.DocLiteralInInterceptor.getPara(...)` 裡解析的。我後來在 CXF 官網的 2.4、2.6、3.1 API 裡都沒搜到這個方法名，可能是這個版本私有。

![DocLiteralInInterceptor 調試現場](https://img.jimmy42x.com/images/2026/09/java/soap-wsdl-parameter-order/cxf-docliteralininterceptor-debug.14963c2b.webp)

```java
    private void getPara(DepthXMLStreamReader xmlReader,
                         DataReader<XMLStreamReader> dr,
                         MessageContentsList parameters,
                         Iterator<MessagePartInfo> itr,
                         Message message) {

        boolean hasNext = true;
        while (itr.hasNext()) {
            MessagePartInfo part = itr.next();
            if (hasNext) {
                hasNext = StaxUtils.toNextElement(xmlReader);
            }
            Object obj = null;
            if (hasNext) {
                QName rname = xmlReader.getName();
                while (part != null
                    && !rname.equals(part.getConcreteName())) {
                    if (part.getXmlSchema() instanceof XmlSchemaElement) {
                        //TODO - should check minOccurs=0 and throw validation exception
                        //thing if the part needs to be here
                        parameters.put(part, null);
                    }

                    if (itr.hasNext()) {
                        part = itr.next();
                    } else {
                        part = null;
                    }
                }
                if (part == null) {
                    return;
                }
                if (rname.equals(part.getConcreteName())) {
                    obj = dr.read(part, xmlReader);
                }
            }
            parameters.put(part, obj);
        }
    }
```

`MessagePartInfo` 是從 WSDL 裡解析出來的約定參數，`rname` 是報文裡實際讀到的元素名。第一次循環時 `part` 指向 `arg0`，報文第一個元素卻是 `arg1`，名字對不上，就 `parameters.put(part, null)`。接著 `part` 取到 `arg1`，這次對上了，把值讀進來。迭代器裡兩個元素走完，報文裡真正的 `arg0` 就被跳過去了。

對方報文大概是這樣（命名空間已替換）：

```xml
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ser="http://service.xxx">
    <soapenv:Header/>
    <soapenv:Body>
        <ser:sync>
            <ser:arg1>arg1</ser:arg1>
            <ser:arg0>arg0</ser:arg0>
        </ser:sync>
    </soapenv:Body>
</soapenv:Envelope>
```

WSDL 裡對應的入參片段：

```xml
<xsd:element name="sync" type="tns:sync"/>
<xsd:complexType name="sync">
  <xsd:sequence>
    <xsd:element minOccurs="0" name="arg0" type="xsd:string"/>
    <xsd:element minOccurs="0" name="arg1" type="xsd:string"/>
  </xsd:sequence>
</xsd:complexType>
```

## 順序從哪來的

CXF 自己的概述只說它能講 SOAP、XML/HTTP、REST 這些協議。真正約束順序的是 XML Schema：`xsd:sequence` 規定子元素必須按聲明順序出現；如果寫成 `xsd:all`，才可以任意順序。Stack Overflow 上也是這麼區分的。

所以歸根到底不是 Dubbo 或 CXF 另搞了一套，是 WSDL 用了 `xsd:sequence`。

## 參考資料

- Dubbo WebService 協議說明：<https://dubbo.gitbooks.io/dubbo-user-book/content/references/protocol/webservice.html>
- Apache CXF Overview：<http://cxf.apache.org/docs/overview.html>
- XML Schema `sequence`：<https://www.w3schools.com/xml/el_sequence.asp>
- [Difference between xsd:all and xsd:sequence](https://stackoverflow.com/questions/16101488/difference-between-xsdall-and-xsdsequence-in-schema-definition)
- 2021 年原文：<https://www.cnblogs.com/Jimmy-cnblog/p/15235380.html>
