# Oasis – Custom Ghost Theme 🌿

Oasis is a modern, clean, and fully responsive custom theme designed for the Ghost CMS. It is built for blogs, tech platforms, NPO websites, and knowledge-sharing communities with a focus on speed, readability, and user experience.

---

## 🚀 Features

- ✅ Fully Responsive Design (Mobile, Tablet & Desktop)
- ✅ Clean & Minimal UI
- ✅ Custom Homepage Sections
- ✅ Tag-based Custom Titles
- ✅ Team Section with Profile Cards
- ✅ Testimonials Section
- ✅ Auto Post Slider
- ✅ Social Media Integration
- ✅ SEO Friendly
- ✅ Fast Loading Performance
- ✅ Custom CSS & JavaScript Support
- ✅ Compatible with Latest Ghost Version

---

## 🛠 Built With

- HTML5  
- CSS3  
- JavaScript  
- Handlebars (Ghost Templating)  
- :contentReference[oaicite:0]{index=0} CMS  

---

## 📁 Theme Structure

```

oasis-theme/
│
├── assets/
│   ├── css/
│   ├── js/
│   └── images/
│
├── partials/
│   
│   
│   
│
├── default.hbs
├── index.hbs
├── post.hbs
├── tag.hbs
├── author.hbs
└── package.json

```

---

## ⚙️ Installation

1. Clone or download the repository:
```

git clone https://github.com/Sakthi10122004/Theme-For-Oasis-Ghost.git

```

2. Upload the theme:
- Ghost Admin → **Settings**
- **Design**
- **Change Theme**
- Upload ZIP

3. Activate the theme.

4. Restart Ghost:
```

ghost restart

```

---

## 📘 Admin Manual (Google Docs)

The complete **Admin User Manual for the Oasis Theme** is available on :contentReference[oaicite:1]{index=1}.

👉 **Access the Admin Manual here:**  
https://docs.google.com/document/d/1d9vjxWrAV22QEujbQL7Tfo-B5aoGUKkgI8as8UNNJ5o/edit?usp=sharing

### The manual covers:
- Theme installation & activation
- Admin dashboard overview
- Homepage section control
- Team member management
- Testimonials configuration
- Tag-based layout usage
- Post & slider control
- Basic troubleshooting

---

## 🎨 Customization

- Edit styles in:
```

/assets/css/

```
- Update scripts in:
```

/assets/js/

```
- Modify layouts using:
```

.hbs template files

```

---

## 📄 Custom Features Included

- Custom Tag Titles
- Dynamic Testimonial Section
- Team Member Cards
- Auto Multi-Post Slider
- Conditional Form Logic
- Verified Experts & NPO Layouts

---

## ✅ Browser Support

- Google Chrome
- Microsoft Edge
- Mozilla Firefox
- Safari

---

## 📌 Minimum Requirements

- Ghost v5+
- Node.js v16+
- Modern Web Browser

---

## 🧪 Development Mode

```

ghost run

```

---

## 👨‍💻 Developed By

**Sakthi, Prasana, Praveen And Jency**  

Theme Name: **Oasis**

---

## ⭐ Support

If you like this theme, please give it a **star ⭐ on GitHub** and share it with others.

For issues or feature requests, open a GitHub issue.

---

---

### 🌿 Oasis Theme – Simplicity Meets Performance
```

## Editing CSS

The site loads one bundled stylesheet, `assets/built/oasis.min.css`, built from
the files in `assets/css/`. **After editing any file in `assets/css/`, run:**

```bash
npm run build
```

(No dependencies needed, just Node.) Include `assets/built/` when zipping/uploading the theme.

### Responsive scaling

The build makes every screen of the same kind show the same layout:

| Screen | Width | Behaviour |
|---|---|---|
| Phones | < 768px | Designed at **390px**, scaled to the screen |
| Tablets | 768–1199px | Unchanged (normal breakpoints) |
| Laptops / desktops | ≥ 1200px | Designed at **1440px**, scaled to the screen |

Keep writing CSS in `px` with normal media queries, and check your design at
390px and 1440px wide. The build converts sizes to `rem` and rewrites any
breakpoint inside the phone or desktop range so it behaves as it does at
390px / 1440px. The scaling rules live in `assets/css/scale.css` and
`build-css.js`. Avoid inline `px` sizes in templates (they won't scale).
