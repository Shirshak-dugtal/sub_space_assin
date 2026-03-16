const GRAPHQL_ENDPOINT = "https://sjpymwuidmabkfpqpjxz.graphql.eu-central-1.nhost.run/v1";

const GET_TODOS_QUERY = `
  query {
    todos {
      id
      title
      is_completed
    }
  }
`;

const INSERT_TODO_MUTATION = `
  mutation ($title: String!) {
    insert_todos_one(object: {title: $title, is_completed: false}) {
      id
      title
      is_completed
    }
  }
`;

const UPDATE_TODO_MUTATION = `
  mutation ($id: uuid!, $status: Boolean!) {
    update_todos_by_pk(pk_columns: {id: $id}, _set: {is_completed: $status}) {
      id
    }
  }
`;

const UPDATE_TODO_TITLE_MUTATION = `
  mutation ($id: uuid!, $title: String!) {
    update_todos_by_pk(pk_columns: {id: $id}, _set: {title: $title}) {
      id
      title
      is_completed
    }
  }
`;

const DELETE_TODO_MUTATION = `
  mutation ($id: uuid!) {
    delete_todos_by_pk(id: $id) {
      id
    }
  }
`;

const addForm = document.getElementById("add-form");
const taskInput = document.getElementById("task-input");
const addButton = document.getElementById("add-button");
const deleteSelectedButton = document.getElementById("delete-selected-button");
const deleteAllButton = document.getElementById("delete-all-button");
const todoList = document.getElementById("todo-list");
const statusText = document.getElementById("status");

let currentTodos = [];

function getGraphQLErrorMessage(errors) {
  const message = errors.map((error) => error.message).join(" | ");

  const isSchemaUnready =
    message.includes("field 'todos' not found in type: 'query_root'") ||
    message.includes("no_queries_available") ||
    message.includes("no mutations exist") ||
    message.includes("field 'insert_todos_one' not found") ||
    message.includes("field 'update_todos_by_pk' not found") ||
    message.includes("field 'delete_todos_by_pk' not found");

  if (isSchemaUnready) {
    return (
      "Nhost backend is reachable but has no public todos schema yet. " +
      "Fix this in your Nhost project: " +
      "(1) Open the Database section and create a table named 'todos' " +
      "with columns: id (UUID, primary key, default gen_random_uuid()), " +
      "title (text, not null), is_completed (boolean, default false), " +
      "created_at (timestamptz, default now()). " +
      "(2) Open the Hasura Console → Data → todos → Permissions. " +
      "Add a role named 'public' and enable select, insert, update, and delete. " +
      "Then reload this page."
    );
  }

  return message;
}

async function graphqlRequest(query, variables = {}) {
  const response = await fetch(GRAPHQL_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ query, variables })
  });

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  const payload = await response.json();

  if (payload.errors && payload.errors.length > 0) {
    throw new Error(getGraphQLErrorMessage(payload.errors));
  }

  return payload.data;
}

function setStatus(message, isError = false) {
  statusText.textContent = message;
  statusText.classList.toggle("error", isError);
}

function renderTodos(todos) {
  todoList.innerHTML = "";
  deleteSelectedButton.disabled = !todos.some((todo) => todo.is_completed);

  if (!todos.length) {
    deleteSelectedButton.disabled = true;
    const emptyItem = document.createElement("li");
    emptyItem.className = "empty";
    emptyItem.textContent = "No tasks yet. Add your first todo.";
    todoList.appendChild(emptyItem);
    return;
  }

  todos.forEach((todo) => {
    const item = document.createElement("li");
    item.className = "todo-item";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "todo-checkbox";
    checkbox.checked = Boolean(todo.is_completed);
    checkbox.dataset.id = todo.id;

    const title = document.createElement("span");
    title.className = "todo-title";
    title.textContent = todo.title;
    if (todo.is_completed) {
      title.classList.add("completed");
    }

    const actions = document.createElement("div");
    actions.className = "todo-actions";

    const editButton = document.createElement("button");
    editButton.className = "edit-btn";
    editButton.textContent = "Edit";
    editButton.dataset.id = todo.id;

    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-btn";
    deleteButton.textContent = "Delete";
    deleteButton.dataset.id = todo.id;

    actions.appendChild(editButton);
    actions.appendChild(deleteButton);
    item.appendChild(checkbox);
    item.appendChild(title);
    item.appendChild(actions);
    todoList.appendChild(item);
  });
}

async function loadTodos() {
  setStatus("Loading tasks...");

  const data = await graphqlRequest(GET_TODOS_QUERY);
  const todos = data.todos || [];
  currentTodos = todos;
  renderTodos(todos);
  setStatus(`${todos.length} task(s) loaded.`);
}

async function addTodo(title) {
  await graphqlRequest(INSERT_TODO_MUTATION, { title });
  await loadTodos();
}

async function updateTodo(id, status) {
  await graphqlRequest(UPDATE_TODO_MUTATION, { id, status });
  await loadTodos();
}

async function deleteTodo(id) {
  await graphqlRequest(DELETE_TODO_MUTATION, { id });
  await loadTodos();
}

async function deleteAllTodos() {
  if (!currentTodos.length) {
    setStatus("No tasks to delete.");
    return;
  }

  const ids = currentTodos.map((todo) => todo.id);
  await Promise.all(ids.map((id) => graphqlRequest(DELETE_TODO_MUTATION, { id })));
  deleteSelectedButton.disabled = true;
  await loadTodos();
}

async function deleteSelectedTodos() {
  const ids = currentTodos.filter((todo) => todo.is_completed).map((todo) => todo.id);

  if (!ids.length) {
    setStatus("Select tasks to delete.");
    return;
  }

  await Promise.all(ids.map((id) => graphqlRequest(DELETE_TODO_MUTATION, { id })));
  deleteSelectedButton.disabled = true;
  await loadTodos();
}

async function editTodoTitle(id, title) {
  await graphqlRequest(UPDATE_TODO_TITLE_MUTATION, { id, title });
  await loadTodos();
}

addForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const title = taskInput.value.trim();
  if (!title) {
    return;
  }

  addButton.disabled = true;
  setStatus("Adding task...");

  try {
    await addTodo(title);
    taskInput.value = "";
    taskInput.focus();
  } catch (error) {
    setStatus(`Failed to add task: ${error.message}`, true);
  } finally {
    addButton.disabled = false;
  }
});

todoList.addEventListener("change", async (event) => {
  const target = event.target;

  if (!(target instanceof HTMLInputElement) || !target.classList.contains("todo-checkbox")) {
    return;
  }

  const id = target.dataset.id;
  if (!id) {
    return;
  }

  setStatus("Updating task...");

  try {
    await updateTodo(id, target.checked);
  } catch (error) {
    setStatus(`Failed to update task: ${error.message}`, true);
  }
});

todoList.addEventListener("click", async (event) => {
  const target = event.target;

  if (target instanceof HTMLElement && target.classList.contains("edit-btn")) {
    const id = target.dataset.id;
    if (!id) {
      return;
    }

    const todo = currentTodos.find((item) => item.id === id);
    const currentTitle = todo ? todo.title : "";
    const updatedTitle = window.prompt("Edit task title:", currentTitle);

    if (updatedTitle === null) {
      return;
    }

    const title = updatedTitle.trim();
    if (!title) {
      setStatus("Task title cannot be empty.", true);
      return;
    }

    if (title === currentTitle) {
      setStatus("No changes made.");
      return;
    }

    setStatus("Updating title...");

    try {
      await editTodoTitle(id, title);
    } catch (error) {
      setStatus(`Failed to edit task: ${error.message}`, true);
    }

    return;
  }

  if (!(target instanceof HTMLElement) || !target.classList.contains("delete-btn")) {
    return;
  }

  const id = target.dataset.id;
  if (!id) {
    return;
  }

  setStatus("Deleting task...");

  try {
    await deleteTodo(id);
  } catch (error) {
    setStatus(`Failed to delete task: ${error.message}`, true);
  }
});

deleteAllButton.addEventListener("click", async () => {
  const confirmed = window.confirm("Delete all tasks? This action cannot be undone.");
  if (!confirmed) {
    return;
  }

  setStatus("Deleting all tasks...");

  try {
    await deleteAllTodos();
  } catch (error) {
    setStatus(`Failed to delete all tasks: ${error.message}`, true);
  }
});

deleteSelectedButton.addEventListener("click", async () => {
  const selectedCount = currentTodos.filter((todo) => todo.is_completed).length;

  if (!selectedCount) {
    setStatus("Select tasks to delete.");
    return;
  }

  const confirmed = window.confirm(`Delete ${selectedCount} selected task(s)?`);
  if (!confirmed) {
    return;
  }

  setStatus("Deleting selected tasks...");

  try {
    await deleteSelectedTodos();
  } catch (error) {
    setStatus(`Failed to delete selected tasks: ${error.message}`, true);
  }
});

loadTodos().catch((error) => {
  setStatus(`Failed to load tasks: ${error.message}`, true);
});