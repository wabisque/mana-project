import Register from "@/views/Register";
import SignIn from "@/views/SignIn";

export default [
  {
    path: "/",
    component: SignIn,
  },
  {
    path: "/login",
    component: SignIn,
  },
  {
    path: "/register",
    component: Register,
  },
];
