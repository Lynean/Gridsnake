import { Router, type IRouter } from "express";
import healthRouter from "./health";
import gamesRouter from "./games";
import playersRouter from "./players";
import sandboxRouter from "./sandbox";

const router: IRouter = Router();

router.use(healthRouter);
router.use(gamesRouter);
router.use(playersRouter);
router.use(sandboxRouter);

export default router;
