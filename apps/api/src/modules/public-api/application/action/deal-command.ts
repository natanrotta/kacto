import { container } from "tsyringe";
import { DealCommand } from "@modules/pipeline/application/service/deal-command";
export const dealCommand = () => container.resolve(DealCommand);
