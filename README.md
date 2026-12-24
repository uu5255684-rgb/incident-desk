# Incident Desk: setup guide

`docs` folder mein tayyar app hai. `config.js` khaali ho to app **is computer ke browser mein** data save karti hai (login aur sharing ke baghair). Har hafte **Download backup** dabayein. Supabase jorne pe data online save hota hai aur har user ka apna login hota hai.

## Asli version on karna

1. supabase.com pe free account aur naya project banayein. Database password sirf apne paas rakhein.
2. **SQL Editor** kholein, `supabase/setup.sql` ka poora text paste karke **Run** dabayein. Sirf ek dafa.
3. **Authentication** ki settings mein nayi signups (Allow new users to sign up) **band** karein.
4. **Authentication > Users > Add user** se apna login banayein (email aur mazboot password).
5. `supabase/first-admin.sql` mein apna email aur naam likh kar SQL Editor mein **Run** karein.
6. Project ki API settings se **Project URL** aur **publishable** (ya **anon**) key copy karke `docs/config.js` mein daalein. **secret / service_role key kabhi na daalein.**
7. `docs/` ki dono files hosting pe upload karein. Phir us ka address Supabase mein **Authentication > URL Configuration > Site URL** mein daalein, taake password reset chale.
8. Login karke **Setup** mein routes, drivers aur buses add karein. Naye staff ka login step 4 ki tarah banta hai, phir **Setup > Users** mein role de kar **On** karein.

## Asli data se pehle

- Company ki likhit ijazat aur IT ka review.
- Do test logins se check karein ke Supervisor ko doosri city ka data nazar nahi aata.
- Har mahine Incidents se Excel download karke mehfooz rakhein. Photos is Excel mein nahi hotin.
- Manzoori ke baad `config.js` mein `pilot: false` karein.

## Code badalna

`npm install`, phir `npm run dev`. `npm test` access rules check karta hai. `npm run build` ke baad `dist/index.html` ko `docs/` mein copy karein.
