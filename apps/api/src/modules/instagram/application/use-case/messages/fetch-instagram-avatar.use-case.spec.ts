import { Readable } from "node:stream";
import {
  InstagramApiError,
  InstagramUnreachableError,
} from "@modules/instagram/domain/value-object/instagram-error";
import {
  DEVICE,
  makeCredentials,
} from "@modules/instagram/test/instagram.factory";
import { mockInstagramInboxRepository } from "@modules/instagram/test/mock-instagram.repositories";
import { makeInstagramContext } from "@modules/instagram/test/instagram.sut";
import { BadRequestError } from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";
import { FetchInstagramAvatarUseCase } from "./fetch-instagram-avatar.use-case";

const PERSON = { deviceId: DEVICE, chatId: "chat-1", igsid: "998877" };
const PICTURE = "https://scontent.cdninstagram.com/p.jpg";

function setup() {
  const context = makeInstagramContext();
  const inbox = mockInstagramInboxRepository();
  context.graph.profile.mockResolvedValue({
    name: "Ana",
    username: "ana",
    pictureUrl: PICTURE,
  });
  const sut = new FetchInstagramAvatarUseCase(
    context.accounts,
    context.instagram,
    context.graph,
    inbox,
    context.logger,
  );
  return { ...context, inbox, sut };
}

describe("FetchInstagramAvatarUseCase", () => {
  it("reads the person's photo from Meta's profile, then downloads it", async () => {
    const { sut, graph } = setup();
    const file = { body: Readable.from(["x"]), mimeType: "image/jpeg" };
    graph.download.mockResolvedValue(file);
    expect(await sut.execute(PERSON)).toBe(file);
    expect(graph.profile).toHaveBeenCalledWith(
      expect.objectContaining({ token: "ig-token" }),
      "998877",
    );
    expect(graph.download).toHaveBeenCalledWith(PICTURE);
  });

  it("saves the name and the username Meta says along, photo or not", async () => {
    const { sut, graph, inbox } = setup();
    graph.profile.mockResolvedValue({
      name: "Ana Lu",
      username: "ana.lu",
      pictureUrl: null,
    });
    await sut.execute(PERSON);
    expect(inbox.saveProfile).toHaveBeenCalledExactlyOnceWith(
      DEVICE,
      "chat-1",
      { name: "Ana Lu", username: "ana.lu" },
    );
  });

  it("a profile that is not saved does not cost the photo", async () => {
    const { sut, graph, inbox, logger } = setup();
    const file = { body: Readable.from(["x"]), mimeType: "image/jpeg" };
    graph.download.mockResolvedValue(file);
    inbox.saveProfile.mockRejectedValue(new Error("no database"));
    expect(await sut.execute(PERSON)).toBe(file);
    expect(logger.warn).toHaveBeenCalledOnce();
  });

  it("has nothing to show without a person or a photo", async () => {
    const noPerson = setup();
    expect(await noPerson.sut.execute({ ...PERSON, igsid: null })).toBeNull();
    expect(noPerson.accounts.findCredentialsInternal).not.toHaveBeenCalled();

    const noPhoto = setup();
    noPhoto.graph.profile.mockResolvedValue({
      name: "Ana",
      username: "ana",
      pictureUrl: null,
    });
    expect(await noPhoto.sut.execute(PERSON)).toBeNull();
    expect(noPhoto.graph.download).not.toHaveBeenCalled();
  });

  it.each([
    ["refuses the person", () => new InstagramApiError(100, null, null)],
    ["cannot reach the person", () => new InstagramApiError(551, null, null)],
  ])("Meta that %s is no photo", async (_, error) => {
    const { sut, graph } = setup();
    graph.profile.mockRejectedValue(error());
    expect(await sut.execute(PERSON)).toBeNull();
  });

  it.each([
    ["expired (4xx)", () => new InstagramApiError(null, null, "HTTP 403")],
    [
      "too large",
      () =>
        new BadRequestError("too large", undefined, ErrorCodes.MEDIA_TOO_LARGE),
    ],
  ])("a file the CDN has %s is no photo", async (_, error) => {
    const { sut, graph } = setup();
    graph.download.mockRejectedValue(error());
    expect(await sut.execute(PERSON)).toBeNull();
  });

  it.each([
    ["a limit", () => new InstagramApiError(4, null, null)],
    ["Meta down", () => new InstagramApiError(2, null, null)],
    ["no answer", () => new InstagramUnreachableError(false)],
  ])("%s is raised, and the photo stays", async (_, error) => {
    const { sut, graph, accounts } = setup();
    const thrown = error();
    graph.profile.mockRejectedValue(thrown);
    await expect(sut.execute(PERSON)).rejects.toBe(thrown);
    expect(accounts.setStatusInternal).not.toHaveBeenCalled();
  });

  it("a bad token, or none, is raised and marks the device", async () => {
    const bad = setup();
    bad.graph.profile.mockRejectedValue(new InstagramApiError(190, null, null));
    await expect(bad.sut.execute(PERSON)).rejects.toMatchObject({
      reason: "auth_invalid",
    });
    expect(bad.accounts.setStatusInternal).toHaveBeenCalledWith(
      DEVICE,
      expect.any(String),
      "auth_invalid",
    );

    const sealed = setup();
    sealed.accounts.findCredentialsInternal.mockResolvedValue(
      makeCredentials({ token: null }),
    );
    await expect(sealed.sut.execute(PERSON)).rejects.toMatchObject({
      reason: "auth_invalid",
    });
    expect(sealed.graph.profile).not.toHaveBeenCalled();
  });

  it("a CDN that does not answer is raised", async () => {
    const { sut, graph } = setup();
    graph.download.mockRejectedValue(new InstagramUnreachableError(true));
    await expect(sut.execute(PERSON)).rejects.toBeInstanceOf(
      InstagramUnreachableError,
    );
  });
});
