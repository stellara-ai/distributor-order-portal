# Manage roles

## What it does

A role is what a person may do. The business makes its own roles, changes what each allows, removes one nobody holds, and gives each person one. A customer's person can also hold a different role at one of their locations.

## Who may

- Make, change or remove a role, and give your team a role: whoever may manage people and roles (`team.manage`). By default, **Administrator**.
- Give a customer's person a role, or another role at one location: whoever may manage clients (`clients.manage`).

## Rules

- **Two kinds, never both.** A role is for your **Team** (office and delivery people) or for **Customers** (a customer's people). A team role holds only office, business and delivery permissions. A customer role always holds **Open ordering** and only ordering permissions. A role that mixes them is refused, on screen, in the use case and in the database.
- A team member holds only a team role; a customer's person holds only a customer role, at their own level and at each location.
- A role's kind is set when it is made and never changes. To have the other kind, make a new role.
- Names are unique in the business, at most 60 characters; the description at most 200.
- The ready-made roles stay: **Administrator**, **Billing**, **Delivery person**, **Customer**, **Customer, view only**. They can be renamed and changed, never removed. **Administrator** can always do everything except drive a route.
- **Assignable to routes** (`routes.assignable`) says who may drive. Only a person whose role holds it can be put on a route, and only they get the delivery notifications: for the orders on their route that day, and for locations on no route. It brings **Delivery screens** with it, kept on while it is on. **Delivery screens** alone is view only; **Load** and **Record deliveries** add those actions. A role change that would take it from someone driving a route is refused: give the route to someone else first.
- Every permission says under its name what it lets someone do.
- A role somebody holds cannot be removed. Give them another first.
- The business always keeps someone who may manage people and roles. A change that would leave nobody is refused.
- Changes to a role are saved together with **Save changes**, so a half-made change never takes anyone's access away.

## What follows

- Everyone holding the role may do what it now allows from their next action. Nobody is told.
- A role given to a person applies at once; at a location, only there. Choosing **Their own role** at a location puts their own role back there.

## Steps on screen

### English

1. Open **Business**, then **Roles**. Each role shows how many people hold it.
2. To make one, tap **Add role**. Type its **Name**, choose **Who it is for**, **Team** or **Customers**, and tap **Add role**. Its page opens.
3. On a role's page, change its **Name** and **What it's for**, and turn each permission on or off. Each group folds away and shows how many are on. Tap **Save changes**, or **Discard** to put it back.
4. **Copy** makes a new role with the same permissions. **Remove** asks you to tap again; it is not shown on a ready-made role.
5. To give a team member a role: **Business**, **Users**, open the person, choose their **Role** and save.
6. To give a customer's person a role: open the client, open the person, choose their **Role**. For one location, tap **A different role at one location** and pick the role there.

### Español

1. Abra **Negocio** y luego **Roles**. Cada rol muestra cuántas personas lo tienen.
2. Para crear uno, toque **Agregar rol**. Escriba su **Nombre**, elija **Para quién es**, **Equipo** o **Clientes**, y toque **Agregar rol**. Se abre su página.
3. En la página del rol, cambie su **Nombre** y **Para qué es**, y active o desactive cada permiso. Cada grupo se pliega y muestra cuántos están activos. Toque **Guardar cambios**, o **Descartar** para dejarlo como estaba.
4. **Copiar** crea un rol nuevo con los mismos permisos. **Eliminar** pide tocar de nuevo; no aparece en un rol incluido.
5. Para dar un rol a alguien del equipo: **Negocio**, **Usuarios**, abra la persona, elija su **Rol** y guarde.
6. Para dar un rol a una persona de un cliente: abra el cliente, abra la persona y elija su **Rol**. Para un local, toque **Otro rol en un local** y elija el rol ahí.

## Tool for agents

### `list_roles` (read)

- **Told to the model:** "Lists the business's roles, each with its permissions, whether it is ready-made, and how many people hold it. Use it before changing or giving a role, to find its id."
- **Input:** none.
- **Permission:** `office.open`. A customer's people cannot list the business's roles.
- **Confirmation:** no.
- **Use case:** `listRoles` (function `settings`).

### `save_role` (write)

- **Told to the model:** "Makes a role, or changes one's name, description or permissions. A role is for the team or for customers, never both: a customer role always includes `order.open` and only ordering permissions. Never add `order.open` to a team role. Ask what the role is for if it is not clear."
- **Input:** `{ id?: string, name?: string (1–60), description?: string (≤200), permissions: string[] (≤50) }`. A new role needs `name`. The permissions given replace the role's.
- **Permission:** `team.manage`.
- **Confirmation:** yes. A person confirms a plain summary: "Make role Invoicing, for the team: Open the office, Invoice."
- **Refusals:** `role_kind` (mixes kinds, or would put a holder on the wrong side), `invalid` (name taken), `last_manager`.
- **Use case:** `saveRole` (function `settings`).

### `remove_role` (write)

- **Told to the model:** "Removes a role nobody holds. Ready-made roles cannot be removed."
- **Input:** `{ id: string }`.
- **Permission:** `team.manage`.
- **Confirmation:** yes.
- **Refusals:** `in_use` (someone holds it, or it is ready-made).
- **Use case:** `removeRole` (function `settings`).

### `set_member_role` (write)

- **Told to the model:** "Gives a person a role. A team member takes a team role; a customer's person takes a customer role."
- **Input:** `{ memberId: string, roleId: string }`.
- **Permission:** `team.manage` for the team; `clients.manage` for a customer's people.
- **Confirmation:** yes. "Give Ana the role Billing."
- **Refusals:** `role_kind`, `last_manager`.
- **Use case:** `setMemberRole` (function `settings`).

### `set_location_role` (write)

- **Told to the model:** "Gives a customer's person a different role at one of their locations, or puts their own role back there with `roleId: null`. Customer roles only."
- **Input:** `{ memberId: string, locationId: string, roleId: string | null }`.
- **Permission:** `clients.manage`.
- **Confirmation:** yes. "Ana only views orders at the Banquet location."
- **Refusals:** `role_kind`.
- **Use case:** `setLocationRole` (function `settings`).
