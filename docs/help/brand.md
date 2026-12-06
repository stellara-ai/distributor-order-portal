# Set the business's brand

## What it does

Makes the app look like the business's own on every screen, for everyone: its main and second colors, the bars, the page background, its greys, the depth of its cards and buttons, glass on its bars, sheets and windows, the shape of its corners, its font, its logo, wordmark and app icon, and the app's name on a phone. The colors, logo and icon can also be taken from the business's website in one step ([brand-from-website.md](brand-from-website.md)).

## Who may

Whoever may change the business's settings (`settings.manage`), and Stellara setting a business up.

## Rules

- **Text stays readable whatever the business picks.** The app works out the words and icons on the main color, the second color and the bars: white or near-black, whichever people read better (measured the way the coming accessibility standard does, APCA, which puts white on mid blues, oranges and greens). A business may choose **White** or **Black** for its main and second colors instead; a choice that is hard to read is saved with a note. High contrast always puts white on its darkened brand colors. Text in the main color on the page is shown a little darker when the color is too light to read. A page background too dark for text to read is refused.
- **The second color** marks the chosen tab and links. One too light to show on a light page is left to the top bar only; tabs and links keep the main color. Reds and ambers are saved with a warning, as they can be taken for a problem or a wait. Two colors that compete (both strong, about as light, far apart in hue) are saved with a warning.
- **Greys** (lines, fields, quiet buttons) lean a little toward the business's colors. **Auto** picks the grey family that suits the main color, as professional design systems do (cool greys with blue, warm with orange or brown, green-grey with green, plum-grey with purple and red), or follows the page background when it has a color. **Plain**, **Warm** and **Cool** choose for the business. **Custom** takes the hue of any color the business picks, just as subtly. Text stays readable on the page whichever is chosen.
- **Glass** lets what lies under a panel show through it, blurred: one slider for the bars at the bottom of a phone (the toolbar and the button bar above it), one for sheets and side drawers, one for windows in the middle of a tablet or computer screen, each from **Solid** (the default) up. Clearer and blur move together, and even at the most a panel keeps two thirds of its own color, so its words stay readable. The screen changes as the slider moves, and a small sample under each slider shows its panel over colored rows. In dark mode, sheets and windows are the raised card grey, so they stand off the black page. The top bar never turns to glass. High contrast, and a phone set to reduce transparency, keep every panel solid.
- **Depth**: **Card depth** and **Button depth**, each **Flat** (no shadow; a card keeps its edge line), **Soft** (the default) or **Lifted** (a longer, softer shadow). Dark mode keeps its own shadows except Flat. High contrast draws lines instead.
- **Hover and press** are worked out from the main color: a shade darker, or lighter for a very dark color. They are not set by hand.
- **On a white page**, cards take a stronger edge so they still show.
- **Corners** (Square, Rounded, Round) and **Font** apply to every screen. Fonts other than the phone's own are carried by the app and loaded once, the first time they are used.
- **High contrast** (a person's own setting) keeps its plain greys, strong lines and darkened brand colors, whatever the brand. Dark mode makes its own colors from the brand's.
- Images: logos and wordmarks a PNG with a transparent background, up to 1 MB, one for light mode and one for dark. The app icon a square PNG of at least 512 × 512 with a solid background.

## What follows

- The brand changes at once, on every screen, for everyone in the business: the office, its customers and its drivers, and on the sign-in page.
- New invoices use the main color, the text chosen for it, and the logo. Invoices already issued keep the look they were issued with.
- The app icon and the name under it change on a phone the next time the app is added to its home screen.

## Steps on screen

### English

1. Open **Business**, then **Brand**. The **Preview** at the top shows each change as it is made.
2. **Main color**: main buttons, chosen rows and quantities. Under it, **Text on main color**: **Auto**, **White** or **Black**, for the words and icons on it.
3. **Secondary color**: the chosen tab and links. **Use default** puts them back in the main color. Under it, once set, **Text on secondary color**: **Auto**, **White** or **Black**.
4. **Bars**: **Plain** keeps the page's color, or choose **Main color** or **Own color**. **Bottom bar on a phone**: **Same as top** or **Plain**.
5. **Background color**: behind every screen in light mode. Light colors only.
6. **Greys**: **Auto**, **Plain**, **Warm**, **Cool** or **Custom**. With **Custom**, pick the color or type its code under it.
7. **Card depth** and **Button depth**: **Flat**, **Soft** or **Lifted**.
8. **Bottom bar glass**, **Sheet glass** and **Modal glass**: slide from **Solid** to more glass. The screen and the sample under the slider change as you slide; it is saved when you let go.
9. **Corners**: **Square**, **Rounded** or **Round**.
10. **Font**: **Phone's own**, or one of the fonts shown, each written in itself.
11. **Logo**, **Wordmark** and **App icon**: tap **Upload**, or **Replace** to change one.
12. **App name on the home screen**: up to 12 letters.

### Español

1. Abra **Negocio** y luego **Marca**. La **Vista previa** de arriba muestra cada cambio al hacerlo.
2. **Color principal**: botones principales, filas elegidas y cantidades. Debajo, **Texto sobre el color principal**: **Auto**, **Blanco** o **Negro**, para las palabras e íconos sobre él.
3. **Color secundario**: la pestaña elegida y los enlaces. **Usar el predeterminado** los vuelve al color principal. Debajo, una vez puesto, **Texto sobre el color secundario**: **Auto**, **Blanco** o **Negro**.
4. **Barras**: **Neutra** mantiene el color de la página, o elija **Color principal** u **Otro color**. **Barra de abajo en el teléfono**: **Igual que arriba** o **Neutra**.
5. **Color de fondo**: detrás de cada pantalla en modo claro. Solo colores claros.
6. **Grises**: **Auto**, **Neutros**, **Cálidos**, **Fríos** o **Propio**. Con **Propio**, elija el color o escriba su código debajo.
7. **Relieve de tarjetas** y **Relieve de botones**: **Plano**, **Suave** o **Alto**.
8. **Cristal en barras de abajo**, **Cristal en hojas** y **Cristal en ventanas**: deslice desde **Sólido** hacia más cristal. La pantalla y la muestra bajo el control cambian al deslizar; se guarda al soltar.
9. **Esquinas**: **Rectas**, **Redondeadas** o **Redondas**.
10. **Letra**: **La del teléfono**, o una de las que se muestran, cada una escrita en sí misma.
11. **Logo**, **Nombre en imagen** e **Ícono de la app**: toque **Subir**, o **Cambiar** para reemplazarlo.
12. **Nombre de la app en el inicio**: hasta 12 letras.

## Tool for agents

### `change_settings` (write), for the brand

- **Told to the model:** "Changes the business's brand. Colors are six-digit hex codes. Say back what will change and ask the person to confirm before saving. A background too dark for text is refused; a second color that is red or amber, or that competes with the main color, is saved with a warning that you pass on. Images are set with `set_brand_image`, and a website's brand is read with `read_brand_from_website`."
- **Input:** `{ changes: [{ key, value }], confirmed }`, one change per setting, with any of these keys: `brand.primary`, `brand.bar` (the second color), `brand.primaryText` and `brand.secondaryText` (`auto`, `white`, `black`), `brand.barStyle` (`neutral`, `main`, `custom`), `brand.barColor`, `brand.bottomBar` (`same`, `neutral`), `brand.background`, `brand.neutral` (`auto`, `plain`, `warm`, `cool`, `custom`), `brand.greyColor` (the color Custom takes its hue from), `brand.toolbarGlass`, `brand.sheetGlass` and `brand.dialogGlass` (whole numbers from 0, solid, to 100), `brand.cardDepth` and `brand.buttonDepth` (`flat`, `soft`, `lifted`), `brand.shape` (`square`, `rounded`, `round`), `brand.font` (`system`, `inter`, `nunito`, `figtree`, `poppins`, `serif`), `brand.appName` (up to 12 letters), `brand.productPhotos` (true or false). A `null` value clears a color, image or name and puts back the default.
- **Permission:** `settings.manage`.
- **Confirmation:** the person confirms what will change before it is saved.
- **Use case:** `changeSettings` (function `settings`).
