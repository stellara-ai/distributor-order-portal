# Take the brand from the business's website

## What it does

Reads the business's own website and sets its look in one step: the main and second colors, the page background, the logo for light and for dark screens (a wide one also as the wordmark), and the app icon. Each piece can be changed after, one by one, on the same screen.

## Who may

Whoever may change the business's settings (`settings.manage`), and Stellara setting a business up.

## Rules

- Only a public website: http or https, on the usual ports, by name. An address that leads inside a private network is refused, at every redirect.
- What the site declares wins over what is guessed. **Main color:** one its style sheets name as the brand or primary color, else its theme color, else the color it uses most. **Second color:** one named as secondary or accent, else the next most used, clearly different from the main one. **Background:** only a light one other than white that the app's text can be read on. The default colors of web frameworks and site builders never count as the business's.
- **Logo:** the image the page marks as its logo, else the picture in its link to the home page. One marked for dark backgrounds (white, inverse) becomes the dark-mode logo. A logo much wider than tall is also set as the wordmark.
- **App icon:** the site's own icon for phones when it has one at least 180 pixels square, made into a 512-pixel square. Otherwise one is made from the logo, centered on the main color, or on white or near black where the logo would not show on it.
- Everything goes through the usual brand rules: images become PNGs of at most 1 MB, and a color the screen warns about is saved with its warning. Dark-mode colors are not taken: the app makes its dark appearance from the colors set.
- Nothing the site does not have is invented. What was not found is left as it was and said.

## What follows

- The brand changes at once for everyone, on every screen, the sign-in page and new invoices.
- The screen says what was set and what was not found, with **Undo**, which puts back every piece as it was. The earlier image files are kept.

## Steps on screen

### English

1. Open **Business**, then **Brand**.
2. Under **From your website**, type the business's website, like lamodistributor.com.
3. Tap **Get brand**. The screen says what was set ("From lamodistributor.com: colors, logo, app icon.") and what was not found.
4. To go back to how it was, tap **Undo**. To change one piece, use its own row below.

### Español

1. Abra **Negocio** y luego **Marca**.
2. En **Desde su sitio web**, escriba el sitio del negocio, como lamodistributor.com.
3. Toque **Tomar marca**. La pantalla dice qué se puso ("De lamodistributor.com: colores, logo, ícono de la app.") y qué no se encontró.
4. Para volver a como estaba, toque **Deshacer**. Para cambiar una sola cosa, use su fila más abajo.

## Tool for agents

### `read_brand_from_website` (read)

- **Told to the model:** "Reads a business's website and gives back the colors, logos and app icon found on it. It changes nothing: to use them, set the colors with `change_settings` and the images with `set_brand_image`, after the person agrees. Ask for the website if it was not given."
- **Input:** `{ website: string }`, a name or an address, such as `lamodistributor.com`.
- **Output:** the address read, the site's name, `colors` (`primary`, `secondary`, `background`, each only when found) and the `logo`, `logoDark` and `icon` images found, each as base64 with its kind (png, jpeg, webp, gif, svg, ico).
- **Permission:** `settings.manage`.
- **Confirmation:** none to read. Setting what was found is a change of settings, confirmed as those are.
- **Use case:** `readBrandFromWebsite` (function `settings`).
