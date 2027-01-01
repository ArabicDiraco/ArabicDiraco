# HomeNet in the App Store and Google Play

What the stores ask, and what to fill in. The app has the parts that Apple requires: deleting your account in the app,
reporting homes, people and chats, blocking people, a word filter, the privacy policy and the terms.

## Before sending it in

1. Join the Apple Developer Program, and set your team in Xcode (`ios/Runner.xcworkspace` → Signing).
2. Put the site and Admin online at homenet.ae (`docs/go-live.md`). The app is empty without them.
3. Set the AUTHENTIC keys on the site, so members can sign in.
4. Replace the example homes and advisors with real ones in Admin. Apple refuses apps with example content.
5. Have a lawyer read `src/lib/legal.ts` (privacy and terms).
6. Look at **Admin → HomeNet → Requests & Reports** every day: reports have to be answered within 24 hours.
7. Give Apple a way to sign in: a test account for AUTHENTIC, or a video of signing in.
8. `flutter build ipa`, and send the file with Transporter.

## Texts

| | English | العربية |
| --- | --- | --- |
| Name | HomeNet: Dubai homes | هوم نت: منازل دبي |
| Subtitle | Buy, rent and place homes | شراء وإيجار وعرض المنازل |
| Keywords | villa,apartment,property,real estate,rent,buy,mortgage,UAE,house,penthouse,office | فيلا,شقة,عقار,عقارات,إيجار,شراء,تمويل,الإمارات,بيت,مكتب |

**English.** Find a villa, apartment or office in Dubai. Search by area, price and rooms, see homes on the map, walk
around them in 3D and count your mortgage. Save the homes you like and talk directly to the person who placed them. Do
you have a home to sell or rent? Place it in six steps. HomeNet is in English and Arabic.

**العربية.** اعثر على فيلا أو شقة أو مكتب في دبي. ابحث حسب المنطقة والسعر وعدد الغرف، وشاهد المنازل على الخريطة، وتجوّل
حولها بالأبعاد الثلاثية، واحسب تمويلك. احفظ المنازل التي تعجبك وتحدّث مباشرة مع من نشرها. هل لديك منزل للبيع أو الإيجار؟
انشره في ست خطوات. هوم نت بالعربية والإنجليزية.

- Category: Lifestyle. Age: 18+ in the terms; answer "yes" to messaging and to content made by members.
- Privacy policy: `https://homenet.ae/en/privacy`. Support: `https://homenet.ae/en/contact`.
- Pictures: the workflow **iPhone app** on GitHub makes them (`iphone-pictures`).

## App privacy

Collected, linked to the member, only to make the app work, never for tracking: name, email address, phone number,
messages, photos, other content made by members, user id. The same list is in `ios/Runner/PrivacyInfo.xcprivacy`.

## Notes for Apple

> Homes can be viewed without an account. Members sign in with AUTHENTIC, our own account system, so Sign in with Apple
> is not needed. Account → Profile → Delete account removes the account at once. Homes, people and chats have a Report
> button; people can be blocked in a chat and on their page. Placing a home is only possible from the UAE.
