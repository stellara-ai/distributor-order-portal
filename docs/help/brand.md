# Set the business's brand

## What it does

Makes the app look like the business's own on every screen, for everyone: its main and second colors, the bars, the page background, its greys, its cards (border and shadow), its text fields, the lift of its buttons, glass on its top bar, bottom bars, sheets, side panels and modals, the Action Center's own look, the shape of its corners, its font, its logo, wordmark and app icon, and the app's name on a phone. The colors, logo and icon can also be taken from the business's website in one step ([brand-from-website.md](brand-from-website.md)).

## Who may

Whoever may change the business's settings (`settings.manage`), and Stellara setting a business up.

## Rules

- **Text stays readable whatever the business picks.** The app works out the words and icons on the main color, the second color and the bars: white or near-black, whichever people read better (measured the way the coming accessibility standard does, APCA, which puts white on mid blues, oranges and greens). A business may choose **White** or **Black** for its main and second colors instead; a choice that is hard to read is saved with a note. High contrast always puts white on its darkened brand colors. Text in the main color on the page is shown a little darker when the color is too light to read. A page background too dark for text to read is refused.
- **The second color** marks links. The chosen tab of any row of tabs is solid in the main color, its words white, on a track tinted with the main color (2026-12-06). One too light to show on a light page is left to the top bar only; tabs and links keep the main color. Reds and ambers are saved with a warning, as they can be taken for a problem or a wait. Two colors that compete (both strong, about as light, far apart in hue) are saved with a warning.
- **Greys** (lines, fields, quiet buttons) lean a little toward the business's colors. **Auto** picks the grey family that suits the main color, as professional design systems do (cool greys with blue, warm with orange or brown, green-grey with green, plum-grey with purple and red), or follows the page background when it has a color. **Plain**, **Warm** and **Cool** choose for the business. **Custom** takes the hue of any color the business picks, just as subtly. Text stays readable on the page whichever is chosen.
- **Glass** lets what lies under a panel show through it, blurred, for five kinds of panel each set on its own: the **top bar**, the **bottom bars** of a phone (the toolbar and the button bar above it), **sheets** from the bottom (views, confirms, forms), **side panels** from the right (the person's menu, notices, the cart, a past order) and **modals** in the middle of a tablet or computer screen. Each has two sliders. **Opacity** is how much of the panel's own color covers what lies under it, from 100% (solid, the default) down to 66%, never lower, so its words stay readable. **Blur** is how far what shows through is smeared, from 0 to 20 px. Clear and sharp together (opacity under 85% with blur under 6 px) is saved with a note that it may be hard to read. The screen changes as a slider moves, and a sample under each panel's sliders shows it over colored rows. In dark mode, sheets, side panels and modals are the raised card grey, so they stand off the black page. The top bar stays pinned on every screen while the screen scrolls under it, so its glass shows on whatever passes under it. High contrast, and a phone set to reduce transparency, keep every panel solid.
- **Cards**: **Card border** **None**, **Solid** (the default) or **Dashed**, and its thickness, 1, 2 or 3 px; **Card elevation**, how far cards stand off the page, from 0 (flat) to 100; **Shadow spread**, how far the shadow reaches past the card, from −8 to 8 px. A sample card shows each change. Dark mode keeps its own card shadow except at elevation 0. High contrast draws a plain line.
- **Picture cards** (the product cards and the favorite cards): each has its own **Card border**, thickness, **Card elevation**, **Shadow spread** and **Corners** (**Small**, **Medium**, **Large**), apart from the other cards. Unset, they keep a hairline edge, a soft lift and medium corners, so they stand off the page even when the other cards are flat.
- **Text fields**: **Outlined** (a line all round, the default), **Filled** (a grey fill, no line) or **Underlined** (only the line under it), for every field in the app. A field being typed in shows the brand's ring; one with a mistake shows a red line. Fields keep the app's own corners whatever **Corners** says, so a field never turns into a pill. High contrast keeps outlined fields.
- **Top bar shadow**: **Flat** (none), **Soft** (the default) or **Lifted**, so the top bar rests on the screen under it, on every screen. In dark mode a faint line stands in for the shadow, but for Flat. High contrast draws its line instead.
- **Flat until scrolled**: on, the top bar has no shadow while nothing is under it, and takes it, gently, once the screen scrolls under it. Off (the default), it always has its shadow.
- **Action Center**, its own look apart from every other sheet (2026-12-06): **Tint**, **Auto** (the default) following the app's appearance, **Light** near white even in dark, or **Dark** glass with white icons and words even in light; and its own **Glass**, solid until set. It moves as every sheet does. High contrast keeps its own.
- **Button depth**: **Flat** (no shadow), **Soft** (the default) or **Lifted** (a longer, softer shadow), for main buttons and the chosen choice. Dark mode keeps its own shadow except Flat.
- **Hover and press** are worked out from the main color: a shade darker, or lighter for a very dark color. They are not set by hand.
- **On a white page**, cards take a stronger edge so they still show.
- **Corners** (Square, Rounded, Round) shape buttons and cards; **Font** applies to every screen. Fonts other than the phone's own are carried by the app and loaded once, the first time they are used.
- **High contrast** (a person's own setting) keeps its plain greys, strong lines and darkened brand colors, whatever the brand. Dark mode makes its own colors from the brand's.
- Images: logos and wordmarks a PNG with a transparent background, up to 1 MB, one for light mode and one for dark. The app icon a square PNG of at least 512 × 512 with a solid background.

## What follows

- The brand changes at once, on every screen, for everyone in the business: the office, its customers and its drivers, and on the sign-in page.
- New invoices use the main color, the text chosen for it, and the logo. Invoices already issued keep the look they were issued with.
- The app icon and the name under it change on a phone the next time the app is added to its home screen.

## Steps on screen

### English

1. Open **Business**, then **Brand**. First the essentials: a preview, **From your website**, **Main color**, **Secondary color**, and **Logo, icon and name**. Under **Fine-tune**, each part opens its own page: **Background and greys**, **Font and corners**, **Bar colors**, **Depth** (top bar, buttons, cards), **Picture cards** (product cards, favorite cards), **Glass** (choose **Top**, **Bottom**, **Sheets**, **Panels** or **Windows**), **Text fields** and **Action Center**. **Brand** at the top of a page goes back. **Back to the look's own**, at the end of a page, puts that part back after asking. Buttons and text fields have **At rest**, **Hover**, **Pressed** (or **Typing**, **Mistake**) above their sample, to see each state.
2. **Main color**: main buttons, chosen rows and quantities. Under it, **Text on main color**: **Auto**, **White** or **Black**, for the words and icons on it.
3. **Secondary color**: the chosen tab and links. **Use default** puts them back in the main color. Under it, once set, **Text on secondary color**: **Auto**, **White** or **Black**.
4. **Bars**: **Plain** keeps the page's color, or choose **Main color** or **Own color**. **Bottom bar on a phone**: **Same as top** or **Plain**.
5. **Background color**: behind every screen in light mode. Light colors only.
6. **Greys**: **Auto**, **Plain**, **Warm**, **Cool** or **Custom**. With **Custom**, pick the color or type its code under it.
7. **Text fields**: **Outlined**, **Filled** or **Underlined**. **Button depth**: **Flat**, **Soft** or **Lifted**.
8. **Card border** (**None**, **Solid** or **Dashed**) and **Border thickness**; **Card elevation** and **Shadow spread** with their sliders. Then **Bottom bars**, **Sheets**, **Side panels** and **Modals**, each with **Opacity** and **Blur**. The screen and the samples change as you slide; it is saved when you let go.
9. **Corners**: **Square**, **Rounded** or **Round**.
10. **Font**: **Phone's own**, or one of the fonts shown, each written in itself.
11. **Logo**, **Wordmark** and **App icon**: tap **Upload**, or **Replace** to change one.
12. **App name on the home screen**: up to 12 letters.

### Español

1. Abra **Negocio** y luego **Marca**. Primero lo esencial: una vista previa, **Desde su sitio web**, **Color principal**, **Color secundario**, y **Logo, ícono y nombre**. En **Ajustes finos**, cada parte abre su propia página: **Fondo y grises**, **Letra y esquinas**, **Color de las barras**, **Profundidad** (barra de arriba, botones, tarjetas), **Tarjetas con fotos** (tarjetas de productos, tarjetas de favoritos), **Cristal** (elija **Arriba**, **Abajo**, **Hojas**, **Paneles** o **Ventanas**), **Campos de texto** y **Centro de acciones**. **Marca** arriba de una página vuelve. **Volver al estilo base**, al final de una página, deja esa parte como el estilo, después de preguntar. Botones y campos de texto tienen **En reposo**, **Encima**, **Pulsado** (o **Escribiendo**, **Error**) sobre su muestra, para ver cada estado.
2. **Color principal**: botones principales, filas elegidas y cantidades. Debajo, **Texto sobre el color principal**: **Auto**, **Blanco** o **Negro**, para las palabras e íconos sobre él.
3. **Color secundario**: la pestaña elegida y los enlaces. **Usar el predeterminado** los vuelve al color principal. Debajo, una vez puesto, **Texto sobre el color secundario**: **Auto**, **Blanco** o **Negro**.
4. **Barras**: **Neutra** mantiene el color de la página, o elija **Color principal** u **Otro color**. **Barra de abajo en el teléfono**: **Igual que arriba** o **Neutra**.
5. **Color de fondo**: detrás de cada pantalla en modo claro. Solo colores claros.
6. **Grises**: **Auto**, **Neutros**, **Cálidos**, **Fríos** o **Propio**. Con **Propio**, elija el color o escriba su código debajo.
7. **Campos de texto**: **Con borde**, **Relleno** o **Subrayado**. **Relieve de botones**: **Plano**, **Suave** o **Alto**.
8. **Borde de tarjetas** (**Ninguno**, **Continuo** o **Discontinuo**) y **Grosor del borde**; **Elevación de tarjetas** y **Extensión de la sombra** con sus controles. Luego **Barras de abajo**, **Hojas**, **Paneles laterales** y **Ventanas**, cada una con **Opacidad** y **Desenfoque**. La pantalla y las muestras cambian al deslizar; se guarda al soltar.
9. **Esquinas**: **Rectas**, **Redondeadas** o **Redondas**.
10. **Letra**: **La del teléfono**, o una de las que se muestran, cada una escrita en sí misma.
11. **Logo**, **Nombre en imagen** e **Ícono de la app**: toque **Subir**, o **Cambiar** para reemplazarlo.
12. **Nombre de la app en el inicio**: hasta 12 letras.

## Tool for agents

### `change_settings` (write), for the brand

- **Told to the model:** "Changes the business's brand. Colors are six-digit hex codes. Say back what will change and ask the person to confirm before saving. A background too dark for text is refused; a second color that is red or amber, or that competes with the main color, is saved with a warning that you pass on, as is glass with opacity under 85 and blur under 6, which may be hard to read. Images are set with `set_brand_image`, and a website's brand is read with `read_brand_from_website`."
- **Input:** `{ changes: [{ key, value }], confirmed }`, one change per setting, with any of these keys: `brand.primary`, `brand.bar` (the second color), `brand.primaryText` and `brand.secondaryText` (`auto`, `white`, `black`), `brand.barStyle` (`neutral`, `main`, `custom`), `brand.barColor`, `brand.bottomBar` (`same`, `neutral`), `brand.background`, `brand.neutral` (`auto`, `plain`, `warm`, `cool`, `custom`), `brand.greyColor` (the color Custom takes its hue from), `brand.glass` (`{ top, bars, sheets, panels, modals }`, each `{ opacity, blur }`: opacity a whole number from 66 to 100, blur from 0 to 20; one left out is solid; send every surface to keep), `brand.card` (`{ border, width, elevation, spread }`: border `none`, `solid` or `dashed`, width 1 to 3, elevation 0 to 100, spread −8 to 8; one left out is the look's), `brand.productCard` and `brand.favoriteCard` (the same as `brand.card`, and `corners`: `small`, `medium` or `large`), `brand.fieldStyle` (`outlined`, `filled`, `underlined`), `brand.buttonDepth` and `brand.topBarDepth` (`flat`, `soft`, `lifted`), `brand.topBarFlatAtRest` (true or false), `brand.shape` (`square`, `rounded`, `round`), `brand.font` (`system`, `inter`, `nunito`, `figtree`, `poppins`, `serif`), `brand.appName` (up to 12 letters), `brand.productPhotos` (true or false). A `null` value clears a color, image or name and puts back the default.
- **Permission:** `settings.manage`.
- **Confirmation:** the person confirms what will change before it is saved.
- **Use case:** `changeSettings` (function `settings`).
